package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * Chain sudoku (数鎖数独, puzzle type 53). Ports:
 *  - answer extraction from frontend/src/extractors/chainSudoku.ts
 *  - progress from frontend/src/progress/chainSudoku.ts
 *  - conflict/completion logic from frontend/src/components/chainSudokuRules.ts, with the
 *    chains of player/solver/src/plugins/chain-sudoku/board.ts (sudokuChains)
 *
 * canonRepr: { hints, links: { h, v, dr, dl } }
 *   - an N x N boxless board (4..9, 6 in print): hints N x N (0 = empty);
 *   - links, each value a style (0 none, 1 black, 2 grey, 3 white): h N x N-1
 *     ((r,c)-(r,c+1)), v N-1 x N ((r,c)-(r+1,c)), dr N-1 x N-1 ((r,c)-(r+1,c+1)),
 *     dl N-1 x N-1 ((r,c+1)-(r+1,c)).
 *   - a chain is a connected group of cells joined by links of one style; the chains
 *     take the place of sudoku's boxes.
 * answer: { hints, notes } exactly as sudoku's.
 *
 * The answer, progress, saved-answer restore and on-track check only read `hints`, so
 * they are [SudokuEngine]'s on the board read as boxless (see [asBoxless]).
 */
object ChainSudokuEngine : PuzzleEngine {
    override val puzzleType: Int = 53

    const val DEFAULT_SIZE = 6
    const val MIN_SIZE = 4
    const val MAX_SIZE = 9

    /** A link slot's grid. */
    enum class Dir(val key: String) { H("h"), V("v"), DR("dr"), DL("dl") }

    /** One link slot: its grid and index. */
    data class Slot(val dir: Dir, val r: Int, val c: Int)

    /** A link grid's rows x cols on an N x N board. */
    fun shape(dir: Dir, n: Int): Pair<Int, Int> = when (dir) {
        Dir.H -> n to n - 1
        Dir.V -> n - 1 to n
        Dir.DR, Dir.DL -> n - 1 to n - 1
    }

    /** The two cells (`row to col`) a slot joins. */
    fun cells(slot: Slot): Pair<Pair<Int, Int>, Pair<Int, Int>> {
        val (dir, r, c) = slot
        return when (dir) {
            Dir.H -> (r to c) to (r to c + 1)
            Dir.V -> (r to c) to (r + 1 to c)
            Dir.DR -> (r to c) to (r + 1 to c + 1)
            Dir.DL -> (r to c + 1) to (r + 1 to c)
        }
    }

    /** The link grids, `[dir][r][c]` = style. */
    data class Links(val grids: Map<Dir, List<List<Int>>>) {
        fun at(slot: Slot): Int = grids[slot.dir]?.getOrNull(slot.r)?.getOrNull(slot.c) ?: 0

        fun with(slot: Slot, style: Int): Links {
            val grid = grids.getValue(slot.dir).mapIndexed { r, line ->
                if (r == slot.r) line.mapIndexed { c, v -> if (c == slot.c) style else v } else line
            }
            return Links(grids + (slot.dir to grid))
        }

        /** Every present slot (style 1-3) on an N x N board. */
        fun slots(n: Int): List<Slot> = Dir.entries.flatMap { dir ->
            val (rows, cols) = shape(dir, n)
            (0 until rows).flatMap { r -> (0 until cols).map { c -> Slot(dir, r, c) } }
        }.filter { at(it) in 1..3 }

        companion object {
            fun empty(n: Int) = Links(Dir.entries.associateWith { dir ->
                val (rows, cols) = shape(dir, n)
                List(rows) { List(cols) { 0 } }
            })
        }
    }

    /** A chain: its style and its cells as ids `row * N + col`, ascending. */
    data class Chain(val style: Int, val cells: List<Int>)

    /** N, the board's side (the hints' side). */
    fun size(canon: JsonObject): Int = (canon["hints"] as? JsonArray)?.size ?: DEFAULT_SIZE

    fun size(puzzle: Puzzle): Int = size(puzzle.canonRepr)

    /** The puzzle as a boxless sudoku of its own size, for [SudokuEngine]'s answer helpers. */
    fun asBoxless(puzzle: Puzzle): Puzzle =
        puzzle.copy(canonRepr = JsonObject(puzzle.canonRepr + ("boxes" to JsonPrimitive(false))))

    fun parseHints(puzzle: Puzzle): Array<IntArray> = SudokuEngine.parseHints(asBoxless(puzzle))

    fun parseLinks(puzzle: Puzzle): Links = parseLinks(puzzle.canonRepr)

    fun parseLinks(canon: JsonObject): Links {
        val n = size(canon)
        val links = canon["links"] as? JsonObject
        return Links(Dir.entries.associateWith { dir ->
            val (rows, cols) = shape(dir, n)
            UnequalSudokuEngine.parseGrid(links?.get(dir.key), rows, cols)
                .map { line -> line.map { if (it in 1..3) it else 0 } }
        })
    }

    /**
     * The chains: connected groups of cells joined by links of one style, ordered by
     * their first cell (then style). A cell with links of two styles is in two chains, a
     * cell with no link in none (format problems).
     */
    fun chains(links: Links, n: Int): List<Chain> {
        val parent = IntArray(3 * n * n) { it }
        val used = BooleanArray(3 * n * n)
        fun find(x: Int): Int {
            var y = x
            while (parent[y] != y) {
                parent[y] = parent[parent[y]]
                y = parent[y]
            }
            return y
        }
        for (slot in links.slots(n)) {
            val base = (links.at(slot) - 1) * n * n
            val (a, b) = cells(slot)
            val na = base + a.first * n + a.second
            val nb = base + b.first * n + b.second
            used[na] = true
            used[nb] = true
            parent[find(na)] = find(nb)
        }
        val groups = LinkedHashMap<Int, MutableList<Int>>()
        val styles = HashMap<Int, Int>()
        for (node in used.indices) {
            if (!used[node]) continue
            val root = find(node)
            groups.getOrPut(root) { mutableListOf() }.add(node % (n * n))
            styles.getOrPut(root) { node / (n * n) + 1 }
        }
        return groups.map { (root, cells) -> Chain(styles.getValue(root), cells.sorted()) }
            .sortedWith(compareBy({ it.cells.first() }, { it.style }))
    }

    /** The merged hint + entered grid (pencil marks ignored). */
    fun grid(hints: Array<IntArray>, userValues: Map<String, Int>): Array<IntArray> =
        UnequalSudokuEngine.grid(hints, userValues)

    /** Cells ("col,row") whose digit repeats in a row, column or chain (every chain counts). */
    fun conflicts(grid: Array<IntArray>, chains: List<Chain>): Set<String> {
        val n = grid.size
        val conflicts = mutableSetOf<String>()
        fun check(ids: List<Int>) {
            ids.filter { grid[it / n][it % n] != 0 }
                .groupBy { grid[it / n][it % n] }
                .values.filter { it.size > 1 }
                .forEach { group -> group.forEach { conflicts.add("${it % n},${it / n}") } }
        }
        for (i in 0 until n) {
            check(List(n) { i * n + it })
            check(List(n) { it * n + i })
        }
        chains.forEach { check(it.cells) }
        return conflicts
    }

    fun findConflicts(puzzle: Puzzle, userValues: Map<String, Int>): Set<String> {
        val n = size(puzzle)
        return conflicts(grid(parseHints(puzzle), userValues), chains(parseLinks(puzzle), n))
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject =
        SudokuEngine.extractAnswer(asBoxless(puzzle), userValues)

    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double =
        SudokuEngine.computeProgress(asBoxless(puzzle), userValues)

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> =
        SudokuEngine.restoreUserValues(asBoxless(puzzle), answer)

    /** All N x N cells filled and no row, column or chain repeats a digit. */
    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val g = grid(parseHints(puzzle), userValues)
        if (g.any { row -> row.any { it == 0 } }) return false
        return findConflicts(puzzle, userValues).isEmpty()
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? =
        SudokuEngine.matchesSolution(asBoxless(puzzle), userValues)
}
