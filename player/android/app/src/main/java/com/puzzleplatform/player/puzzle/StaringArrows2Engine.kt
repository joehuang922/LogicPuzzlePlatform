package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Staring Arrows 2 (puzzle type 60). Ports frontend/src/components/staringArrows2Rules.ts
 * (values, pairs, completion, progress, Errors On, format problems) and the board's drag
 * and click input, the extractor and the progress calculator.
 *
 * Arrows go in white cells; every arrow faces exactly one partner along its row or column
 * (the first arrow it meets, pointing back, with at least one white cell between), each
 * number counts the arrows beside it, and the arrow-free white cells are connected.
 *
 * canonRepr: { cells: rows x cols, -1 white, 0-4 black with a number, 5 black }. Player
 * values are "r,c" -> 1 up | 2 right | 3 down | 4 left | 5 dot, as on web; empty cells are
 * omitted. answer: { arrows: rows x cols } with the same states, black cells 0.
 */
object StaringArrows2Engine : PuzzleEngine {
    override val puzzleType: Int = 60

    const val EMPTY = 0
    const val UP = 1
    const val RIGHT = 2
    const val DOWN = 3
    const val LEFT = 4
    const val DOT = 5
    const val WHITE = -1
    const val BLACK = 5

    private val STEP = mapOf(UP to (-1 to 0), RIGHT to (0 to 1), DOWN to (1 to 0), LEFT to (0 to -1))
    private val NEIGHBOURS = listOf(-1 to 0, 1 to 0, 0 to -1, 0 to 1)

    fun key(r: Int, c: Int) = "$r,$c"
    fun isArrow(s: Int) = s in UP..LEFT
    fun opposite(d: Int) = (d + 1) % 4 + 1

    /** The arrow pointing from (r, c) toward (r2, c2) in the same row or column. */
    fun arrowToward(r: Int, c: Int, r2: Int, c2: Int): Int = when {
        r2 < r -> UP
        r2 > r -> DOWN
        c2 > c -> RIGHT
        else -> LEFT
    }

    /** The question (also the authoring draft). */
    data class Board(val cells: List<List<Int>>) {
        val rows: Int get() = cells.size
        val cols: Int get() = cells.firstOrNull()?.size ?: 0
        fun isWhite(r: Int, c: Int) = cells.getOrNull(r)?.getOrNull(c) == WHITE
        fun at(r: Int, c: Int): Int? = cells.getOrNull(r)?.getOrNull(c)
    }

    private fun intGrid(el: Any?): List<List<Int>> = (el as? JsonArray)?.map { row ->
        (row as? JsonArray)?.map { (it as? JsonPrimitive)?.intOrNull ?: WHITE } ?: emptyList()
    } ?: emptyList()

    fun boardFromCanon(canon: JsonObject): Board = Board(intGrid(canon["cells"]))

    fun parseBoard(puzzle: Puzzle): Board = boardFromCanon(puzzle.canonRepr)

    fun canonOf(board: Board): JsonObject = JsonObject(
        mapOf("cells" to JsonArray(board.cells.map { row -> JsonArray(row.map { JsonPrimitive(it) }) }))
    )

    /** Player states per cell from values (port of fromValues). */
    fun grid(board: Board, values: Map<String, Int>): Array<IntArray> {
        val g = Array(board.rows) { IntArray(board.cols) }
        for ((k, v) in values) {
            val parts = k.split(",")
            if (parts.size != 2) continue
            val r = parts[0].toIntOrNull() ?: continue
            val c = parts[1].toIntOrNull() ?: continue
            if (!board.isWhite(r, c) || v !in UP..DOT) continue
            g[r][c] = v
        }
        return g
    }

    /** Player values for [grid] (port of toValues): empty cells omitted. */
    fun values(grid: Array<IntArray>): Map<String, Int> {
        val out = LinkedHashMap<String, Int>()
        for (r in grid.indices) for (c in grid[r].indices) if (grid[r][c] != EMPTY) out[key(r, c)] = grid[r][c]
        return out
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject {
        val g = grid(parseBoard(puzzle), userValues)
        return JsonObject(mapOf("arrows" to JsonArray(g.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })))
    }

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> {
        val board = parseBoard(puzzle)
        val out = LinkedHashMap<String, Int>()
        (answer["arrows"] as? JsonArray)?.forEachIndexed { r, row ->
            (row as? JsonArray)?.forEachIndexed { c, el ->
                val s = (el as? JsonPrimitive)?.intOrNull ?: return@forEachIndexed
                if (board.isWhite(r, c) && s in UP..DOT) out[key(r, c)] = s
            }
        }
        return out
    }

    /** First arrow along the arrow at (r, c)'s direction: (row, col, distance), and the cells passed. */
    class Look(val hit: Triple<Int, Int, Int>?, val passed: List<Pair<Int, Int>>)

    fun lookAhead(board: Board, grid: Array<IntArray>, r: Int, c: Int): Look {
        val (dr, dc) = STEP.getValue(grid[r][c])
        val passed = mutableListOf<Pair<Int, Int>>()
        var nr = r + dr
        var nc = c + dc
        var dist = 1
        while (board.isWhite(nr, nc)) {
            if (isArrow(grid[nr][nc])) return Look(Triple(nr, nc, dist), passed)
            passed += nr to nc
            nr += dr
            nc += dc
            dist++
        }
        return Look(null, passed)
    }

    fun hasPartner(board: Board, grid: Array<IntArray>, r: Int, c: Int): Boolean {
        val hit = lookAhead(board, grid, r, c).hit ?: return false
        return hit.third >= 2 && grid[hit.first][hit.second] == opposite(grid[r][c])
    }

    /** Valid facing pairs, each once, (r1, c1) above or left of (r2, c2). */
    fun validPairs(board: Board, grid: Array<IntArray>): List<IntArray> {
        val out = mutableListOf<IntArray>()
        for (r in grid.indices) for (c in grid[r].indices) {
            val s = grid[r][c]
            if (s != DOWN && s != RIGHT) continue
            if (!hasPartner(board, grid, r, c)) continue
            val hit = lookAhead(board, grid, r, c).hit!!
            out += intArrayOf(r, c, hit.first, hit.second)
        }
        return out
    }

    /** Component ids of the white cells for which [open] holds (-1 elsewhere). */
    private fun components(board: Board, open: (Int, Int) -> Boolean): Array<IntArray> {
        val id = Array(board.rows) { IntArray(board.cols) { -1 } }
        var n = 0
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            if (id[r][c] >= 0 || !board.isWhite(r, c) || !open(r, c)) continue
            val stack = ArrayDeque<Pair<Int, Int>>()
            stack.addLast(r to c)
            id[r][c] = n
            while (stack.isNotEmpty()) {
                val (cr, cc) = stack.removeLast()
                for ((dr, dc) in NEIGHBOURS) {
                    val nr = cr + dr
                    val nc = cc + dc
                    if (!board.isWhite(nr, nc) || id[nr][nc] >= 0 || !open(nr, nc)) continue
                    id[nr][nc] = n
                    stack.addLast(nr to nc)
                }
            }
            n++
        }
        return id
    }

    private fun arrowsBeside(board: Board, grid: Array<IntArray>, r: Int, c: Int): Pair<Int, Int> {
        var arrows = 0
        var open = 0
        for ((dr, dc) in NEIGHBOURS) {
            if (!board.isWhite(r + dr, c + dc)) continue
            val s = grid[r + dr][c + dc]
            if (isArrow(s)) arrows++ else if (s == EMPTY) open++
        }
        return arrows to open
    }

    fun solves(board: Board, grid: Array<IntArray>): Boolean {
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            val v = board.cells[r][c]
            if (v == WHITE) {
                if (isArrow(grid[r][c]) && !hasPartner(board, grid, r, c)) return false
            } else if (v in 0..4 && arrowsBeside(board, grid, r, c).first != v) {
                return false
            }
        }
        val id = components(board) { r, c -> !isArrow(grid[r][c]) }
        return id.maxOfOrNull { row -> row.maxOrNull() ?: -1 }?.let { it <= 0 } ?: true
    }

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val board = parseBoard(puzzle)
        return board.rows > 0 && solves(board, grid(board, userValues))
    }

    /** Percent of white cells covered by valid pairs (port of staringArrows2Progress). */
    fun progress(board: Board, grid: Array<IntArray>): Double {
        val white = board.cells.sumOf { row -> row.count { it == WHITE } }
        if (white == 0) return 0.0
        val covered = HashSet<Pair<Int, Int>>()
        for ((r1, c1, r2, c2) in validPairs(board, grid).map { it.toList() }) {
            for (r in r1..r2) for (c in c1..c2) covered += r to c
        }
        return (covered.size * 100.0 / white).roundToInt().toDouble()
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? {
        val board = parseBoard(puzzle)
        val arrows = SolutionCheck.grid(puzzle.solutionRepr?.get("arrows"), board.rows, board.cols) ?: return null
        return SolutionCheck.matches(userValues) { key, value ->
            val (r, c) = SolutionCheck.pair(key) ?: return@matches null
            val want = arrows.getOrNull(r)?.getOrNull(c) ?: return@matches null
            if (value == EMPTY) null else want == (if (value == DOT) 0 else value)
        }
    }

    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val board = parseBoard(puzzle)
        return progress(board, grid(board, userValues))
    }

    /** What more input can't fix (Errors On); keys are "r,c". */
    data class Errors(val arrows: Set<String>, val clues: Set<String>, val dots: Set<String>)

    fun errors(board: Board, grid: Array<IntArray>): Errors {
        val arrows = HashSet<String>()
        val clues = HashSet<String>()
        val dots = HashSet<String>()
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            val v = board.cells[r][c]
            if (v == WHITE) {
                if (!isArrow(grid[r][c])) continue
                val look = lookAhead(board, grid, r, c)
                val hit = look.hit
                val bad = if (hit != null) {
                    hit.third < 2 || grid[hit.first][hit.second] != opposite(grid[r][c])
                } else {
                    look.passed.drop(1).none { (pr, pc) -> grid[pr][pc] == EMPTY }
                }
                if (bad) arrows += key(r, c)
            } else if (v in 0..4) {
                val (a, open) = arrowsBeside(board, grid, r, c)
                if (a > v || a + open < v) clues += key(r, c)
            }
        }
        val id = components(board) { r, c -> !isArrow(grid[r][c]) }
        val groups = HashSet<Int>()
        for (r in grid.indices) for (c in grid[r].indices) if (grid[r][c] == DOT) groups += id[r][c]
        if (groups.size > 1) {
            for (r in grid.indices) for (c in grid[r].indices) if (grid[r][c] == DOT) dots += key(r, c)
        }
        return Errors(arrows, clues, dots)
    }

    /**
     * A finished drag from [start] to [end] (same row or column), as (row, col): to the
     * next cell sets one arrow in the start cell pointing at it, further a facing pair at
     * both ends. The changed "r,c" values, or null when nothing changes (port of the web
     * board's applyDrag).
     */
    fun dragChanges(board: Board, start: Pair<Int, Int>, end: Pair<Int, Int>): Map<String, Int>? {
        val (sr, sc) = start
        val (er, ec) = end
        val dist = abs(er - sr) + abs(ec - sc)
        if (dist == 0 || (sr != er && sc != ec) || !board.isWhite(sr, sc) || !board.isWhite(er, ec)) return null
        val out = linkedMapOf(key(sr, sc) to arrowToward(sr, sc, er, ec))
        if (dist >= 2) out[key(er, ec)] = arrowToward(er, ec, sr, sc)
        return out
    }

    /** Where a drag from [start] over cell [at] lands: snapped onto the start's row or column. */
    fun dragTarget(start: Pair<Int, Int>, at: Pair<Int, Int>): Pair<Int, Int> {
        val (sr, sc) = start
        val (r, c) = at
        return if (abs(r - sr) > abs(c - sc)) r to sc else sr to c
    }

    /** A tap: an arrow clears, empty becomes a dot, a dot clears (port of applyClick). */
    fun tapValue(current: Int): Int = if (current == EMPTY) DOT else EMPTY

    data class Problem(val message: String, val cell: Pair<Int, Int>? = null)

    /** Format problems: a hard block, also rejected by the API (port of staringArrows2FormatProblems). */
    fun formatProblems(board: Board): List<Problem> {
        val out = mutableListOf<Problem>()
        val cols = board.cols
        if (board.cells.any { it.size != cols }) return listOf(Problem("The grid isn't rectangular"))
        if (board.rows < 2 || cols < 2) out += Problem("The board must be at least 2x2 cells")
        for (r in 0 until board.rows) for (c in 0 until cols) {
            val v = board.cells[r][c]
            if (v !in 0..4) continue
            val white = NEIGHBOURS.count { (dr, dc) -> board.isWhite(r + dr, c + dc) }
            if (v > white) out += Problem("The $v at R${r + 1}C${c + 1} has only $white white neighbours", r to c)
        }
        return out
    }

    /** Overridable warnings: likely misreads (port of staringArrows2Warnings). */
    fun warnings(board: Board): List<Problem> {
        val flat = board.cells.flatten()
        val out = mutableListOf<Problem>()
        if (flat.none { it in 0..4 }) out += Problem("No numbers")
        if (WHITE !in flat) out += Problem("No white cells")
        return out
    }
}
