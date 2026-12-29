package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/**
 * Three-way Road (puzzle type 56). Ports frontend/src/components/threeWayRoadRules.ts, the
 * extractor (frontend/src/extractors/threeWayRoad.ts) and progress
 * (frontend/src/progress/threeWayRoad.ts).
 *
 * canonRepr: { width, height, triangles: [[row, col]], circles: [{ dr, dc, color }] }
 * (Tetro Chain K's circles plus ▽ cells). Shade some cells: every cell not shaded is
 * white; a ▽ is white with exactly 3 white neighbours, every other white cell has exactly
 * 2; the white cells are connected with no 2x2 block; circles show the majority.
 *
 * userValues "col,row" -> 1 shaded / 2 dot, through the shared shade/mark tap cycle (▽
 * cells take no input). answer: { states: rows x cols } (0 unset, 1 shaded, 2 dot).
 */
object ThreeWayRoadEngine : ShadeMarkEngine {
    override val puzzleType: Int = 56

    const val UNSET = ShadeCycle.EMPTY
    const val SHADED = ShadeCycle.SHADED
    const val DOT = ShadeCycle.MARKED

    data class Board(
        val rows: Int,
        val cols: Int,
        val triangles: Set<Pair<Int, Int>>,
        val circles: List<KuralinEngine.Circle>,
    )

    override fun cellKey(col: Int, row: Int): String = "$col,$row"

    fun parseBoard(puzzle: Puzzle): Board = parseBoard(puzzle.canonRepr)

    fun parseBoard(canon: JsonObject): Board {
        val k = KuralinEngine.parseBoard(canon)
        val triangles = (canon["triangles"] as? JsonArray)?.mapNotNull { el ->
            val pair = el as? JsonArray ?: return@mapNotNull null
            val r = (pair.getOrNull(0) as? JsonPrimitive)?.intOrNull ?: return@mapNotNull null
            val c = (pair.getOrNull(1) as? JsonPrimitive)?.intOrNull ?: return@mapNotNull null
            r to c
        }?.toSet() ?: emptySet()
        return Board(k.rows, k.cols, triangles, k.circles)
    }

    /** ▽ cells are always white and take no input. */
    override fun shadeGroup(puzzle: Puzzle, col: Int, row: Int): ShadeGroup? =
        if ((row to col) in parseBoard(puzzle).triangles) null else ShadeGroup(listOf(col to row))

    fun states(board: Board, userValues: Map<String, Int>): Array<IntArray> =
        Array(board.rows) { r ->
            IntArray(board.cols) { c ->
                when (val v = userValues[cellKey(c, r)]) {
                    SHADED, DOT -> v
                    else -> UNSET
                }
            }
        }

    private val ORTHO = listOf(1 to 0, -1 to 0, 0 to 1, 0 to -1)

    fun neighbours(board: Board, r: Int, c: Int): List<Pair<Int, Int>> =
        ORTHO.map { (dr, dc) -> r + dr to c + dc }.filter { (nr, nc) -> nr in 0 until board.rows && nc in 0 until board.cols }

    /** White neighbours a white cell needs: 3 on a ▽, 2 elsewhere (web: degreeTarget). */
    fun degreeTarget(board: Board, r: Int, c: Int): Int = if ((r to c) in board.triangles) 3 else 2

    /** The in-board cells (row, col) a circle touches. */
    fun circleCells(board: Board, circle: KuralinEngine.Circle): List<Pair<Int, Int>> =
        KuralinEngine.touchedCells(circle).filter { (r, c) -> r in 0 until board.rows && c in 0 until board.cols }

    private fun circleHolds(color: Int, shaded: Int, n: Int): Boolean = when (color) {
        KuralinEngine.BLACK_CIRCLE -> 2 * shaded > n
        KuralinEngine.WHITE_CIRCLE -> 2 * shaded < n
        else -> 2 * shaded == n
    }

    /** The white (not shaded) cells form one orthogonally connected group (web: whitesConnected). */
    fun whitesConnected(board: Board, states: Array<IntArray>): Boolean {
        val whites = ArrayList<Pair<Int, Int>>()
        for (r in 0 until board.rows) for (c in 0 until board.cols) if (states[r][c] != SHADED) whites.add(r to c)
        if (whites.isEmpty()) return false
        val seen = hashSetOf(whites[0])
        val stack = ArrayDeque<Pair<Int, Int>>()
        stack.addLast(whites[0])
        while (stack.isNotEmpty()) {
            val (r, c) = stack.removeLast()
            for (n in neighbours(board, r, c)) {
                if (states[n.first][n.second] != SHADED && seen.add(n)) stack.addLast(n)
            }
        }
        return seen.size == whites.size
    }

    /** Top-left cells of 2x2 blocks where every cell passes [white]. */
    private fun whiteBlocks(board: Board, white: (Int, Int) -> Boolean): List<Pair<Int, Int>> = buildList {
        for (r in 0 until board.rows - 1) for (c in 0 until board.cols - 1) {
            if (white(r, c) && white(r + 1, c) && white(r, c + 1) && white(r + 1, c + 1)) add(r to c)
        }
    }

    /** The five rules, every cell not shaded counting as white (web: validateThreeWayRoad). */
    fun solved(board: Board, states: Array<IntArray>): Boolean {
        if (board.triangles.any { (r, c) -> r in 0 until board.rows && c in 0 until board.cols && states[r][c] == SHADED }) {
            return false
        }
        for (k in board.circles) {
            val cells = circleCells(board, k)
            if (!circleHolds(k.color, cells.count { (r, c) -> states[r][c] == SHADED }, cells.size)) return false
        }
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            if (states[r][c] == SHADED) continue
            val white = neighbours(board, r, c).count { (nr, nc) -> states[nr][nc] != SHADED }
            if (white != degreeTarget(board, r, c)) return false
        }
        if (whiteBlocks(board) { r, c -> states[r][c] != SHADED }.isNotEmpty()) return false
        return whitesConnected(board, states)
    }

    /** Circles (by index) and cells (row, col) the decided cells already break (web: brokenClues). */
    data class Broken(val circles: Set<Int>, val cells: Set<Pair<Int, Int>>)

    fun brokenClues(board: Board, userValues: Map<String, Int>): Broken {
        val states = states(board, userValues)
        val tri = board.triangles
        fun white(r: Int, c: Int) = states[r][c] == DOT || ((r to c) in tri && states[r][c] != SHADED)
        fun open(r: Int, c: Int) = states[r][c] == UNSET && (r to c) !in tri
        val circles = HashSet<Int>()
        board.circles.forEachIndexed { i, k ->
            val cells = circleCells(board, k)
            val n = cells.size
            val on = cells.count { (r, c) -> states[r][c] == SHADED }
            val off = cells.count { (r, c) -> white(r, c) }
            val ok = when (k.color) {
                KuralinEngine.BLACK_CIRCLE -> 2 * (n - off) > n
                KuralinEngine.WHITE_CIRCLE -> 2 * on < n
                else -> 2 * on <= n && 2 * off <= n
            }
            if (!ok) circles.add(i)
        }
        val cells = HashSet<Pair<Int, Int>>()
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            if ((r to c) in tri && states[r][c] == SHADED) {
                cells.add(r to c)
                continue
            }
            if (!white(r, c)) continue
            val ns = neighbours(board, r, c)
            val w = ns.count { (nr, nc) -> white(nr, nc) }
            val u = ns.count { (nr, nc) -> open(nr, nc) }
            val target = degreeTarget(board, r, c)
            if (w > target || w + u < target) cells.add(r to c)
        }
        for ((r, c) in whiteBlocks(board, ::white)) {
            cells.add(r to c)
            cells.add(r to c + 1)
            cells.add(r + 1 to c)
            cells.add(r + 1 to c + 1)
        }
        return Broken(circles, cells)
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject {
        val states = states(parseBoard(puzzle), userValues)
        return JsonObject(mapOf("states" to JsonArray(states.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })))
    }

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> {
        val states = answer["states"] as? JsonArray ?: return emptyMap()
        val out = HashMap<String, Int>()
        states.forEachIndexed { r, rowEl ->
            (rowEl as? JsonArray)?.forEachIndexed { c, el ->
                val v = (el as? JsonPrimitive)?.intOrNull
                if (v == SHADED || v == DOT) out[cellKey(c, r)] = v
            }
        }
        return out
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? {
        val board = parseBoard(puzzle)
        val states = SolutionCheck.grid(puzzle.solutionRepr?.get("states"), board.rows, board.cols) ?: return null
        return SolutionCheck.matches(userValues, SolutionCheck.onOff(states, "", SHADED, DOT, rowFirst = false))
    }

    /** Non-▽ cells shaded or dotted, over all non-▽ cells (web: threeWayRoadProgress). */
    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val board = parseBoard(puzzle)
        val states = states(board, userValues)
        var total = 0
        var decided = 0
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            if ((r to c) in board.triangles) continue
            total++
            if (states[r][c] != UNSET) decided++
        }
        return if (total == 0) 0.0 else decided.toDouble() / total * 100.0
    }

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val board = parseBoard(puzzle)
        return board.rows > 0 && board.cols > 0 && solved(board, states(board, userValues))
    }
}
