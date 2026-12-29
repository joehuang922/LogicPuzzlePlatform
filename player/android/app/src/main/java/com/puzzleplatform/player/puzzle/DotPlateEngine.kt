package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/**
 * Dot Plate (puzzle type 59). Ports frontend/src/components/dotPlateRules.ts (values,
 * blocks, completion, progress, Errors On, format problems), the extractor and the
 * progress calculator.
 *
 * Lines along the grid divide the board into blocks: none a rectangle, none holding a
 * 2x2 square, no line dead-ending inside a block, and exactly 3 lines (the border
 * included) at every black dot.
 *
 * canonRepr: { dots: (rows+1) x (cols+1) grid points, grids: { h, v } given lines }.
 * Edge grids: h (rows-1) x cols is the edge below cell (r, c); v rows x (cols-1) the edge
 * right of it. Player values are "h:r,c" / "v:r,c" -> 1 (line) | 2 (cross), as on web;
 * empty and given edges are omitted. answer: { grids: { h, v } } with every interior
 * edge's state, given lines as 1.
 */
object DotPlateEngine : PuzzleEngine {
    override val puzzleType: Int = 59

    const val EMPTY = 0
    const val LINE = 1
    const val CROSS = 2

    fun hKey(r: Int, c: Int) = "h:$r,$c"
    fun vKey(r: Int, c: Int) = "v:$r,$c"

    /** The question: grid-point dots and the given lines (also the authoring draft). */
    data class Board(val dots: List<List<Int>>, val h: List<List<Int>>, val v: List<List<Int>>) {
        val rows: Int get() = dots.size - 1
        val cols: Int get() = (dots.firstOrNull()?.size ?: 1) - 1
        fun isDot(r: Int, c: Int) = dots.getOrNull(r)?.getOrNull(c) == 1
        fun given(kind: Char, r: Int, c: Int) = (if (kind == 'h') h else v).getOrNull(r)?.getOrNull(c) == 1
    }

    /** Edge states: h (rows-1) x cols, v rows x (cols-1); 0 empty, 1 line, 2 cross. */
    class Edges(val h: Array<IntArray>, val v: Array<IntArray>) {
        fun at(kind: Char, r: Int, c: Int): Int = (if (kind == 'h') h else v).getOrNull(r)?.getOrNull(c) ?: EMPTY
    }

    private fun intGrid(el: Any?): List<List<Int>> = (el as? JsonArray)?.map { row ->
        (row as? JsonArray)?.map { (it as? JsonPrimitive)?.intOrNull ?: 0 } ?: emptyList()
    } ?: emptyList()

    fun boardFromCanon(canon: JsonObject): Board {
        val grids = canon["grids"] as? JsonObject
        return Board(intGrid(canon["dots"]), intGrid(grids?.get("h")), intGrid(grids?.get("v")))
    }

    fun parseBoard(puzzle: Puzzle): Board = boardFromCanon(puzzle.canonRepr)

    private fun grid(rows: List<List<Int>>) = JsonArray(rows.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })

    fun canonOf(board: Board): JsonObject = JsonObject(
        mapOf(
            "dots" to grid(board.dots),
            "grids" to JsonObject(mapOf("h" to grid(board.h), "v" to grid(board.v))),
        )
    )

    fun emptyEdges(rows: Int, cols: Int) = Edges(
        Array(maxOf(rows - 1, 0)) { IntArray(cols) },
        Array(maxOf(rows, 0)) { IntArray(maxOf(cols - 1, 0)) },
    )

    /** Edge states from player values, given lines forced to lines (port of fromValues). */
    fun edges(board: Board, values: Map<String, Int>): Edges {
        val e = emptyEdges(board.rows, board.cols)
        for ((key, value) in values) {
            if (key.length < 3 || key[1] != ':' || (value != LINE && value != CROSS)) continue
            val grid = when (key[0]) { 'h' -> e.h; 'v' -> e.v; else -> continue }
            val parts = key.substring(2).split(",")
            if (parts.size != 2) continue
            val r = parts[0].toIntOrNull() ?: continue
            val c = parts[1].toIntOrNull() ?: continue
            val row = grid.getOrNull(r) ?: continue
            if (c in row.indices) row[c] = value
        }
        for ((kind, grid) in listOf('h' to e.h, 'v' to e.v)) {
            for (r in grid.indices) for (c in grid[r].indices) if (board.given(kind, r, c)) grid[r][c] = LINE
        }
        return e
    }

    /** Player values for [edges] (port of toValues): empty and given edges omitted. */
    fun values(board: Board, edges: Edges): Map<String, Int> {
        val out = LinkedHashMap<String, Int>()
        for ((kind, grid) in listOf('h' to edges.h, 'v' to edges.v)) {
            for (r in grid.indices) for (c in grid[r].indices) {
                val s = grid[r][c]
                if (s != EMPTY && !board.given(kind, r, c)) out["$kind:$r,$c"] = s
            }
        }
        return out
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject {
        val e = edges(parseBoard(puzzle), userValues)
        fun g(rows: Array<IntArray>) = JsonArray(rows.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })
        return JsonObject(mapOf("grids" to JsonObject(mapOf("h" to g(e.h), "v" to g(e.v)))))
    }

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> {
        val board = parseBoard(puzzle)
        val grids = answer["grids"] as? JsonObject ?: return emptyMap()
        val out = LinkedHashMap<String, Int>()
        for (kind in listOf('h', 'v')) {
            intGrid(grids[kind.toString()]).forEachIndexed { r, row ->
                row.forEachIndexed { c, s ->
                    if ((s == LINE || s == CROSS) && !board.given(kind, r, c)) out["$kind:$r,$c"] = s
                }
            }
        }
        return out
    }

    /** Lines at grid point (r, c), the border included, and its edges still empty. */
    data class PointCount(val lines: Int, val open: Int)

    fun pointCount(edges: Edges, rows: Int, cols: Int, r: Int, c: Int): PointCount {
        val onRow = r == 0 || r == rows
        val onCol = c == 0 || c == cols
        val around = mutableListOf<Int?>() // null = border
        if (c > 0) around += if (onRow) null else edges.at('h', r - 1, c - 1)
        if (c < cols) around += if (onRow) null else edges.at('h', r - 1, c)
        if (r > 0) around += if (onCol) null else edges.at('v', r - 1, c - 1)
        if (r < rows) around += if (onCol) null else edges.at('v', r, c - 1)
        return PointCount(around.count { it == null || it == LINE }, around.count { it == EMPTY })
    }

    /** Block id of each cell: cells joined across edges that aren't lines. */
    fun blocks(rows: Int, cols: Int, edges: Edges): Array<IntArray> {
        val id = Array(rows) { IntArray(cols) { -1 } }
        var count = 0
        for (r0 in 0 until rows) for (c0 in 0 until cols) {
            if (id[r0][c0] >= 0) continue
            id[r0][c0] = count
            val stack = ArrayDeque<Pair<Int, Int>>()
            stack.addLast(r0 to c0)
            while (stack.isNotEmpty()) {
                val (r, c) = stack.removeLast()
                fun go(nr: Int, nc: Int, open: Boolean) {
                    if (open && id[nr][nc] < 0) {
                        id[nr][nc] = count
                        stack.addLast(nr to nc)
                    }
                }
                if (r + 1 < rows) go(r + 1, c, edges.h[r][c] != LINE)
                if (r > 0) go(r - 1, c, edges.h[r - 1][c] != LINE)
                if (c + 1 < cols) go(r, c + 1, edges.v[r][c] != LINE)
                if (c > 0) go(r, c - 1, edges.v[r][c - 1] != LINE)
            }
            count++
        }
        return id
    }

    class BlockInfo(val cells: MutableList<Pair<Int, Int>> = mutableListOf()) {
        var rectangle = false
        var square2x2 = false
        var innerLine = false
        var final = true
        val valid: Boolean get() = !rectangle && !square2x2 && !innerLine
    }

    fun blockInfo(rows: Int, cols: Int, edges: Edges): List<BlockInfo> {
        val id = blocks(rows, cols, edges)
        val n = (id.maxOfOrNull { row -> row.maxOrNull() ?: -1 } ?: -1) + 1
        val out = List(n) { BlockInfo() }
        val box = Array(n) { intArrayOf(Int.MAX_VALUE, Int.MAX_VALUE, Int.MIN_VALUE, Int.MIN_VALUE) }
        for (r in 0 until rows) for (c in 0 until cols) {
            val k = id[r][c]
            out[k].cells += r to c
            val b = box[k]
            b[0] = minOf(b[0], r); b[1] = minOf(b[1], c); b[2] = maxOf(b[2], r); b[3] = maxOf(b[3], c)
        }
        out.forEachIndexed { k, b ->
            val (r0, c0, r1, c1) = box[k].toList()
            b.rectangle = b.cells.size == (r1 - r0 + 1) * (c1 - c0 + 1)
        }
        fun inner(s: Int, a: Int, b: Int) {
            if (a != b) return
            if (s == LINE) out[a].innerLine = true else if (s == EMPTY) out[a].final = false
        }
        for (r in 0 until rows - 1) for (c in 0 until cols) inner(edges.h[r][c], id[r][c], id[r + 1][c])
        for (r in 0 until rows) for (c in 0 until cols - 1) inner(edges.v[r][c], id[r][c], id[r][c + 1])
        for (r in 0 until rows - 1) for (c in 0 until cols - 1) {
            val k = id[r][c]
            if (id[r + 1][c] == k && id[r][c + 1] == k && id[r + 1][c + 1] == k) out[k].square2x2 = true
        }
        return out
    }

    /** True when [edges] solve [board] (port of validateDotPlate). */
    fun solves(board: Board, edges: Edges): Boolean {
        val rows = board.rows
        val cols = board.cols
        if (rows < 1 || cols < 1) return false
        for ((kind, grid) in listOf('h' to edges.h, 'v' to edges.v)) {
            for (r in grid.indices) for (c in grid[r].indices) if (board.given(kind, r, c) && grid[r][c] != LINE) return false
        }
        for (r in 0..rows) for (c in 0..cols) {
            if (board.isDot(r, c) && pointCount(edges, rows, cols, r, c).lines != 3) return false
        }
        return blockInfo(rows, cols, edges).all { it.valid }
    }

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val board = parseBoard(puzzle)
        return solves(board, edges(board, userValues))
    }

    /** Port of dotPlateProgress: percent of cells in valid blocks. */
    fun progress(board: Board, edges: Edges): Double {
        val total = board.rows * board.cols
        if (board.rows <= 0 || board.cols <= 0) return 0.0
        val good = blockInfo(board.rows, board.cols, edges).filter { it.valid }.sumOf { it.cells.size }
        return Math.round(good * 100.0 / total).toDouble()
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
        return progress(board, edges(board, userValues))
    }

    /** What Errors On marks: dots "r,c", cells "r,c", line keys "h:r,c" / "v:r,c". */
    data class Errors(val dots: Set<String>, val cells: Set<String>, val lines: Set<String>)

    /** Port of dotPlateErrors: only mistakes more lines or crosses can't fix. */
    fun errors(board: Board, edges: Edges): Errors {
        val rows = board.rows
        val cols = board.cols
        val dots = HashSet<String>()
        val cells = HashSet<String>()
        val lines = HashSet<String>()
        for (r in 0..rows) for (c in 0..cols) {
            val (lineCount, open) = pointCount(edges, rows, cols, r, c)
            if (board.isDot(r, c) && (lineCount > 3 || lineCount + open < 3)) dots += "$r,$c"
            val inside = r in 1 until rows && c in 1 until cols
            if (inside && lineCount == 1 && open == 0) {
                for ((key, s) in listOf(
                    hKey(r - 1, c - 1) to edges.h[r - 1][c - 1],
                    hKey(r - 1, c) to edges.h[r - 1][c],
                    vKey(r - 1, c - 1) to edges.v[r - 1][c - 1],
                    vKey(r, c - 1) to edges.v[r][c - 1],
                )) if (s == LINE) lines += key
            }
        }
        for (b in blockInfo(rows, cols, edges)) {
            if (b.final && (b.rectangle || b.square2x2)) b.cells.forEach { (r, c) -> cells += "$r,$c" }
        }
        for (r in 0 until rows - 1) for (c in 0 until cols - 1) {
            if (edges.h[r][c] == CROSS && edges.h[r][c + 1] == CROSS && edges.v[r][c] == CROSS && edges.v[r + 1][c] == CROSS) {
                for ((dr, dc) in listOf(0 to 0, 0 to 1, 1 to 0, 1 to 1)) cells += "${r + dr},${c + dc}"
            }
        }
        return Errors(dots, cells, lines)
    }

    /** A format problem, at a grid point when it has one. */
    data class Problem(val message: String, val point: Pair<Int, Int>? = null)

    /** Port of dotPlateFormatProblems: the API rejects these, so they block saving. */
    fun formatProblems(board: Board): List<Problem> {
        val rows = board.rows
        val cols = board.cols
        if (board.dots.isEmpty() || board.dots.any { it.size != cols + 1 }) return listOf(Problem("The dot grid isn't rectangular"))
        if (rows < 2 || cols < 2) return listOf(Problem("The board must be at least 2x2 cells"))
        if (board.h.size != rows - 1 || board.h.any { it.size != cols } || board.v.size != rows || board.v.any { it.size != cols - 1 }) {
            return listOf(Problem("The given lines don't fit a ${rows}x$cols board"))
        }
        val given = Edges(board.h.map { it.toIntArray() }.toTypedArray(), board.v.map { it.toIntArray() }.toTypedArray())
        val out = mutableListOf<Problem>()
        for (r in 0..rows) for (c in 0..cols) {
            if (!board.isDot(r, c)) continue
            val where = "point R${r}C$c"
            if ((r == 0 || r == rows) && (c == 0 || c == cols)) {
                out += Problem("A dot on the corner $where: it can only have 2 lines", r to c)
            } else if (pointCount(given, rows, cols, r, c).lines > 3) {
                out += Problem("The dot at $where has more than 3 lines", r to c)
            }
        }
        return out
    }

    /** Port of dotPlateWarnings: overridable misreads. */
    fun warnings(board: Board): List<Problem> =
        if (board.dots.any { row -> row.any { it == 1 } }) emptyList() else listOf(Problem("No dots"))
}
