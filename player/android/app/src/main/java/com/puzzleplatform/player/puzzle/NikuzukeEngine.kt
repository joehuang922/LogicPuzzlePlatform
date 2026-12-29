package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/**
 * Nikuzuke (puzzle type 54). Ports frontend/src/components/nikuzukeRules.ts (blocks,
 * crossings, completion, errors, progress, the segment <-> path walk) and the web
 * extractor / progress calculator.
 *
 * The player draws borders to divide the board into blocks. A block is a connected group
 * of cells, joined through orthogonal neighbours with no border between them and through
 * skeleton segments (8-way steps between cell centres). Every block holds one clue equal
 * to its size; the cells of two crossing segments (the two diagonals of one corner) are
 * in different blocks; no border lies inside a block.
 *
 * canonRepr: { cells: int[][] (0 = no clue), skeletons: [[row, col], ...][] }.
 * answer: { grids: { h: (rows-1) x cols, v: rows x (cols-1) } }, 1 = border.
 * Borders ride in userValues as "h:r,c" -> 1 / "v:r,c" -> 1, as on web (and Double Choco).
 */
object NikuzukeEngine : PuzzleEngine {
    override val puzzleType: Int = 54

    fun hKey(r: Int, c: Int): String = "h:$r,$c"
    fun vKey(r: Int, c: Int): String = "v:$r,$c"

    /** A cell, (row, col). */
    data class Cell(val r: Int, val c: Int) : Comparable<Cell> {
        override fun compareTo(other: Cell): Int = compareValuesBy(this, other, { it.r }, { it.c })
    }

    /** One skeleton step, its ends in reading order. */
    data class Segment(val a: Cell, val b: Cell) {
        /** The corner a diagonal passes, as its lower-right cell; null when orthogonal. */
        val corner: Cell? get() = if (a.r == b.r || a.c == b.c) null else Cell(maxOf(a.r, b.r), maxOf(a.c, b.c))

        companion object {
            fun of(x: Cell, y: Cell): Segment = if (x < y) Segment(x, y) else Segment(y, x)
        }
    }

    /** The canon: clues (0 = none) and skeleton paths. Doubles as the authoring draft. */
    data class Board(val cells: List<List<Int>>, val skeletons: List<List<Cell>>) {
        val rows: Int get() = cells.size
        val cols: Int get() = cells.firstOrNull()?.size ?: 0

        fun onBoard(p: Cell): Boolean = p.r in 0 until rows && p.c in 0 until cols
        fun clueAt(r: Int, c: Int): Int = cells.getOrNull(r)?.getOrNull(c) ?: 0
    }

    /** h: (rows-1) x cols, v: rows x (cols-1), 1 = a border. */
    class Walls(val h: Array<IntArray>, val v: Array<IntArray>)

    fun isStep(a: Cell, b: Cell): Boolean {
        val dr = kotlin.math.abs(a.r - b.r)
        val dc = kotlin.math.abs(a.c - b.c)
        return dr <= 1 && dc <= 1 && dr + dc > 0
    }

    fun parseBoard(puzzle: Puzzle): Board = boardFromCanon(puzzle.canonRepr)

    fun boardFromCanon(canon: JsonObject): Board {
        val cells = (canon["cells"] as? JsonArray)?.map { row ->
            (row as? JsonArray)?.map { (it as? JsonPrimitive)?.intOrNull ?: 0 } ?: emptyList()
        } ?: emptyList()
        val skeletons = (canon["skeletons"] as? JsonArray)?.map { path ->
            (path as? JsonArray)?.mapNotNull { p ->
                val pair = p as? JsonArray ?: return@mapNotNull null
                val r = (pair.getOrNull(0) as? JsonPrimitive)?.intOrNull ?: return@mapNotNull null
                val c = (pair.getOrNull(1) as? JsonPrimitive)?.intOrNull ?: return@mapNotNull null
                Cell(r, c)
            } ?: emptyList()
        } ?: emptyList()
        return Board(cells, skeletons)
    }

    fun canonOf(board: Board): JsonObject = JsonObject(
        mapOf(
            "cells" to JsonArray(board.cells.map { row -> JsonArray(row.map { JsonPrimitive(it) }) }),
            "skeletons" to JsonArray(board.skeletons.map { path ->
                JsonArray(path.map { JsonArray(listOf(JsonPrimitive(it.r), JsonPrimitive(it.c))) })
            }),
        ),
    )

    /** The distinct valid segments (steps off the board or not 8-way are skipped). */
    fun segments(board: Board): List<Segment> {
        val seen = LinkedHashSet<Segment>()
        for (path in board.skeletons) {
            for (i in 1 until path.size) {
                val a = path[i - 1]
                val b = path[i]
                if (board.onBoard(a) && board.onBoard(b) && isStep(a, b)) seen.add(Segment.of(a, b))
            }
        }
        return seen.toList()
    }

    /** Pairs of segments that cross (the two diagonals through one corner). */
    fun crossings(segments: List<Segment>): List<Pair<Segment, Segment>> =
        segments.filter { it.corner != null }.groupBy { it.corner!! }.values
            .filter { it.size == 2 }.map { it[0] to it[1] }

    fun emptyWalls(rows: Int, cols: Int) =
        Walls(Array(maxOf(rows - 1, 0)) { IntArray(cols) }, Array(rows) { IntArray(maxOf(cols - 1, 0)) })

    fun walls(board: Board, userValues: Map<String, Int>): Walls {
        val w = emptyWalls(board.rows, board.cols)
        for ((key, value) in userValues) {
            if (value != 1) continue
            val parts = key.drop(2).split(",")
            val r = parts.getOrNull(0)?.toIntOrNull() ?: continue
            val c = parts.getOrNull(1)?.toIntOrNull() ?: continue
            when {
                key.startsWith("h:") && r in 0 until board.rows - 1 && c in 0 until board.cols -> w.h[r][c] = 1
                key.startsWith("v:") && r in 0 until board.rows && c in 0 until board.cols - 1 -> w.v[r][c] = 1
            }
        }
        return w
    }

    private class Dsu(n: Int) {
        val parent = IntArray(n) { it }
        fun find(x: Int): Int {
            var y = x
            while (parent[y] != y) {
                parent[y] = parent[parent[y]]
                y = parent[y]
            }
            return y
        }
        fun union(a: Int, b: Int) {
            parent[find(a)] = find(b)
        }
    }

    /** Block id per cell, 0..n-1 in reading order of each block's first cell. */
    fun blockIds(board: Board, w: Walls): Array<IntArray> {
        val rows = board.rows
        val cols = board.cols
        val dsu = Dsu(rows * cols)
        for (r in 0 until rows) for (c in 0 until cols) {
            if (c + 1 < cols && w.v[r][c] != 1) dsu.union(r * cols + c, r * cols + c + 1)
            if (r + 1 < rows && w.h[r][c] != 1) dsu.union(r * cols + c, (r + 1) * cols + c)
        }
        for (s in segments(board)) dsu.union(s.a.r * cols + s.a.c, s.b.r * cols + s.b.c)
        val ids = HashMap<Int, Int>()
        return Array(rows) { r -> IntArray(cols) { c -> ids.getOrPut(dsu.find(r * cols + c)) { ids.size } } }
    }

    data class BlockInfo(
        val cells: MutableList<Cell> = mutableListOf(),
        val clues: MutableList<Int> = mutableListOf(),
        var crossing: Boolean = false,
        var innerWall: Boolean = false,
    ) {
        val valid: Boolean get() = clues.size == 1 && clues[0] == cells.size && !crossing && !innerWall
    }

    fun blockInfos(board: Board, w: Walls): Pair<Array<IntArray>, List<BlockInfo>> {
        val ids = blockIds(board, w)
        val blocks = ArrayList<BlockInfo>()
        fun get(id: Int): BlockInfo {
            while (blocks.size <= id) blocks.add(BlockInfo())
            return blocks[id]
        }
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            val b = get(ids[r][c])
            b.cells.add(Cell(r, c))
            if (board.cells[r][c] > 0) b.clues.add(board.cells[r][c])
        }
        for (r in 0 until board.rows - 1) for (c in 0 until board.cols) {
            if (w.h[r][c] == 1 && ids[r][c] == ids[r + 1][c]) get(ids[r][c]).innerWall = true
        }
        for (r in 0 until board.rows) for (c in 0 until board.cols - 1) {
            if (w.v[r][c] == 1 && ids[r][c] == ids[r][c + 1]) get(ids[r][c]).innerWall = true
        }
        for ((s, t) in crossings(segments(board))) {
            if (ids[s.a.r][s.a.c] == ids[t.a.r][t.a.c]) get(ids[s.a.r][s.a.c]).crossing = true
        }
        return ids to blocks
    }

    private fun ragged(board: Board) = board.rows == 0 || board.cols == 0 || board.cells.any { it.size != board.cols }

    fun isSolved(board: Board, w: Walls): Boolean {
        if (ragged(board)) return false
        val blocks = blockInfos(board, w).second
        return blocks.isNotEmpty() && blocks.all { it.valid }
    }

    /**
     * Errors: On. Cells of settled blocks (at most one clue) that break a rule: no clue,
     * size not the clue, a crossing or a border inside. Port of brokenCells.
     */
    fun brokenCells(board: Board, w: Walls): Set<Cell> {
        if (ragged(board)) return emptySet()
        return blockInfos(board, w).second.filter { it.clues.size <= 1 && !it.valid }.flatMap { it.cells }.toSet()
    }

    fun progress(board: Board, w: Walls): Double {
        if (ragged(board)) return 0.0
        val counted = blockInfos(board, w).second.filter { it.valid }.sumOf { it.cells.size }
        return counted.toDouble() / (board.rows * board.cols) * 100.0
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject {
        val w = walls(parseBoard(puzzle), userValues)
        fun grid(rows: Array<IntArray>) = JsonArray(rows.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })
        return JsonObject(mapOf("grids" to JsonObject(mapOf("h" to grid(w.h), "v" to grid(w.v)))))
    }

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> {
        val board = parseBoard(puzzle)
        val grids = answer["grids"] as? JsonObject ?: return emptyMap()
        val out = mutableMapOf<String, Int>()
        fun read(name: String, rows: Int, cols: Int, key: (Int, Int) -> String) {
            val arr = grids[name] as? JsonArray ?: return
            for (r in 0 until rows) {
                val row = arr.getOrNull(r) as? JsonArray ?: continue
                for (c in 0 until cols) if ((row.getOrNull(c) as? JsonPrimitive)?.intOrNull == 1) out[key(r, c)] = 1
            }
        }
        read("h", board.rows - 1, board.cols, ::hKey)
        read("v", board.rows, board.cols - 1, ::vKey)
        return out
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? {
        val board = parseBoard(puzzle)
        val grids = puzzle.solutionRepr?.get("grids") as? JsonObject ?: return null
        val expect = SolutionCheck.layered(
            "h:" to SolutionCheck.grid(grids["h"], board.rows - 1, board.cols),
            "v:" to SolutionCheck.grid(grids["v"], board.rows, board.cols - 1),
        )
        return SolutionCheck.matches(userValues, expect)
    }

    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val board = parseBoard(puzzle)
        return progress(board, walls(board, userValues))
    }

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val board = parseBoard(puzzle)
        return isSolved(board, walls(board, userValues))
    }

    /**
     * Write segments as paths (port of segmentsToPaths): each walk starts at the
     * reading-order first cell with an odd number of unused segments (else the first with
     * any) and steps to the reading-order first unused neighbour until stuck.
     */
    fun segmentsToPaths(segments: Collection<Segment>): List<List<Cell>> {
        val uniq = segments.map { Segment.of(it.a, it.b) }.toSet()
        val adj = HashMap<Cell, MutableList<Cell>>()
        for (s in uniq) {
            adj.getOrPut(s.a) { mutableListOf() }.add(s.b)
            adj.getOrPut(s.b) { mutableListOf() }.add(s.a)
        }
        adj.values.forEach { it.sort() }
        val cells = adj.keys.sorted()
        val used = HashSet<Segment>()
        fun free(c: Cell) = adj.getValue(c).filter { Segment.of(c, it) !in used }
        val paths = mutableListOf<List<Cell>>()
        while (true) {
            val start = cells.firstOrNull { free(it).size % 2 == 1 } ?: cells.firstOrNull { free(it).isNotEmpty() } ?: break
            val path = mutableListOf(start)
            var cur = start
            while (true) {
                val next = free(cur).firstOrNull() ?: break
                used.add(Segment.of(cur, next))
                path.add(next)
                cur = next
            }
            paths.add(path)
        }
        return paths
    }
}
