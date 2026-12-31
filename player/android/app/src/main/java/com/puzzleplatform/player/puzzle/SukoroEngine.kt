package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/**
 * Sukoro (puzzle type 74). Ports frontend/src/components/sukoroRules.ts, the extractor
 * (frontend/src/extractors/sukoro.ts) and progress (frontend/src/progress/sukoro.ts).
 *
 * canonRepr: { cells: rows x cols }: 0 no given, 1-4 a given.
 *
 * Every number is how many of its orthogonal neighbours hold a number; equal numbers are
 * never orthogonally adjacent and all numbers form one connected group.
 *
 * userValues "col,row" -> 1-4 a number, [CIRCLE] (a number goes here) or [CROSS] (stays
 * empty); givens never stored. answer: { numbers, marks }: rows x cols, numbers with the
 * givens filled in, marks 1 circle / 2 cross.
 */
object SukoroEngine : PuzzleEngine {
    override val puzzleType: Int = 74

    const val UNSET = 0
    const val MAX = 4
    const val CIRCLE = 5
    const val CROSS = 6

    fun cellKey(col: Int, row: Int): String = "$col,$row"

    /** The givens, rectangular (short rows padded with 0). */
    data class Board(val cells: List<List<Int>>) {
        val rows: Int get() = cells.size
        val cols: Int get() = cells.firstOrNull()?.size ?: 0
        fun given(r: Int, c: Int): Int = cells.getOrNull(r)?.getOrNull(c) ?: 0
        fun isGiven(r: Int, c: Int): Boolean = given(r, c) > 0
    }

    fun parseBoard(canon: JsonObject): Board {
        val outer = canon["cells"] as? JsonArray ?: return Board(emptyList())
        val rows = outer.map { rowEl -> (rowEl as? JsonArray)?.map { (it as? JsonPrimitive)?.intOrNull ?: 0 } ?: emptyList() }
        val cols = rows.firstOrNull()?.size ?: 0
        return Board(rows.map { row -> List(cols) { c -> row.getOrElse(c) { 0 } } })
    }

    fun parseBoard(puzzle: Puzzle): Board = parseBoard(puzzle.canonRepr)

    private fun isNumber(v: Int) = v in 1..MAX

    /** Holds a number, known or not. */
    private fun isFilled(v: Int) = isNumber(v) || v == CIRCLE

    /** What every cell holds, givens filled in (web: boardOf). */
    fun grid(board: Board, userValues: Map<String, Int>): Array<IntArray> =
        Array(board.rows) { r ->
            IntArray(board.cols) { c ->
                if (board.isGiven(r, c)) board.given(r, c)
                else (userValues[cellKey(c, r)] ?: UNSET).takeIf { it in 1..CROSS } ?: UNSET
            }
        }

    private val ORTHO = listOf(1 to 0, -1 to 0, 0 to 1, 0 to -1)

    /** How many orthogonal neighbours of (r, c) pass (web: countAround). */
    private fun countAround(grid: Array<IntArray>, r: Int, c: Int, pass: (Int) -> Boolean): Int =
        ORTHO.count { (dr, dc) -> grid.getOrNull(r + dr)?.getOrNull(c + dc)?.let(pass) == true }

    private fun equalNeighbour(grid: Array<IntArray>, r: Int, c: Int): Boolean = countAround(grid, r, c) { it == grid[r][c] } > 0

    /** Connected groups of cells (row, col) that pass, in reading order of their first cell (web: groups). */
    private fun groups(grid: Array<IntArray>, pass: (Int) -> Boolean): List<List<Pair<Int, Int>>> {
        val seen = Array(grid.size) { r -> BooleanArray(grid[r].size) { c -> !pass(grid[r][c]) } }
        val out = ArrayList<List<Pair<Int, Int>>>()
        for (r in grid.indices) for (c in grid[r].indices) {
            if (seen[r][c]) continue
            seen[r][c] = true
            val group = arrayListOf(r to c)
            var next = 0
            while (next < group.size) {
                val (y, x) = group[next++]
                for ((dr, dc) in ORTHO) {
                    if (seen.getOrNull(y + dr)?.getOrNull(x + dc) != false) continue
                    seen[y + dr][x + dc] = true
                    group.add(y + dr to x + dc)
                }
            }
            out.add(group)
        }
        return out
    }

    /** Every number counts its numbered neighbours, equal ones stay apart, all are one group (web: validateSukoro). */
    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val grid = grid(parseBoard(puzzle), userValues)
        for (r in grid.indices) for (c in grid[r].indices) {
            val v = grid[r][c]
            if (isNumber(v) && (countAround(grid, r, c, ::isNumber) != v || equalNeighbour(grid, r, c))) return false
        }
        return groups(grid, ::isNumber).size == 1
    }

    /** Cells (row, col) that are already wrong, for Errors: On (web: brokenCells). */
    fun brokenCells(board: Board, userValues: Map<String, Int>): Set<Pair<Int, Int>> {
        val grid = grid(board, userValues)
        val out = HashSet<Pair<Int, Int>>()
        for (r in grid.indices) for (c in grid[r].indices) {
            val v = grid[r][c]
            if (!isNumber(v)) continue
            val least = countAround(grid, r, c, ::isFilled)
            val most = countAround(grid, r, c) { it != CROSS }
            if (least > v || most < v || equalNeighbour(grid, r, c)) out.add(r to c)
        }
        val parts = groups(grid) { it != CROSS }
            .map { group -> group.filter { (r, c) -> isFilled(grid[r][c]) } }
            .filter { it.isNotEmpty() }
        val main = parts.indices.maxByOrNull { parts[it].size } // the first of the largest
        parts.forEachIndexed { i, part -> if (i != main) out.addAll(part) }
        return out
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject {
        val grid = grid(parseBoard(puzzle), userValues)
        fun json(of: (Int) -> Int) = JsonArray(grid.map { row -> JsonArray(row.map { JsonPrimitive(of(it)) }) })
        return JsonObject(
            mapOf(
                "numbers" to json { if (isNumber(it)) it else 0 },
                "marks" to json { if (it == CIRCLE) 1 else if (it == CROSS) 2 else 0 },
            )
        )
    }

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> {
        val board = parseBoard(puzzle)
        fun at(field: String, r: Int, c: Int): Int =
            (((answer[field] as? JsonArray)?.getOrNull(r) as? JsonArray)?.getOrNull(c) as? JsonPrimitive)?.intOrNull ?: 0
        val out = HashMap<String, Int>()
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            if (board.isGiven(r, c)) continue
            val number = at("numbers", r, c)
            val mark = at("marks", r, c)
            val v = if (isNumber(number)) number else if (mark == 1) CIRCLE else if (mark == 2) CROSS else UNSET
            if (v != UNSET) out[cellKey(c, r)] = v
        }
        return out
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? {
        val board = parseBoard(puzzle)
        val numbers = SolutionCheck.grid(puzzle.solutionRepr?.get("numbers"), board.rows, board.cols) ?: return null
        val number = SolutionCheck.digits(numbers, MAX)
        return SolutionCheck.matches(userValues, SolutionCheck.Expect { key, value ->
            if (value != CIRCLE && value != CROSS) return@Expect number.check(key, value)
            val (c, r) = SolutionCheck.pair(key) ?: return@Expect null
            val want = numbers.getOrNull(r)?.getOrNull(c) ?: return@Expect null
            (want > 0) == (value == CIRCLE)
        })
    }

    /** Cells without a given that hold a number or a cross, over all of them (web: sukoroProgress). */
    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val board = parseBoard(puzzle)
        val grid = grid(board, userValues)
        var total = 0
        var decided = 0
        for (r in grid.indices) for (c in grid[r].indices) {
            if (board.isGiven(r, c)) continue
            total++
            if (grid[r][c] != UNSET && grid[r][c] != CIRCLE) decided++
        }
        return if (total == 0) 0.0 else decided.toDouble() / total * 100.0
    }
}
