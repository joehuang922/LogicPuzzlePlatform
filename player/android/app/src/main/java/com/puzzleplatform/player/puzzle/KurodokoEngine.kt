package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/**
 * Kurodoko (puzzle type 73). Ports frontend/src/components/kurodokoRules.ts, the
 * extractor (frontend/src/extractors/kurodoko.ts) and progress
 * (frontend/src/progress/kurodoko.ts).
 *
 * canonRepr: { cells: rows x cols }: 0 empty, n > 0 a circled clue. Clue cells are never
 * shaded and take no input.
 *
 * A clue is how many unshaded cells it sees straight up, down, left and right, itself
 * included once; shaded cells never touch orthogonally and the unshaded cells form one
 * connected area.
 *
 * userValues "col,row" -> 1 shaded / 2 dot, through the shared shade/mark tap cycle;
 * clue cells never stored. answer: { states: rows x cols } (0 unset, 1 shaded, 2 dot).
 */
object KurodokoEngine : ShadeMarkEngine {
    override val puzzleType: Int = 73

    const val UNSET = ShadeCycle.EMPTY
    const val SHADED = ShadeCycle.SHADED
    const val DOT = ShadeCycle.MARKED

    override fun cellKey(col: Int, row: Int): String = "$col,$row"

    /** The clue grid, rectangular (short rows padded with 0). */
    data class Board(val cells: List<List<Int>>) {
        val rows: Int get() = cells.size
        val cols: Int get() = cells.firstOrNull()?.size ?: 0
        fun clue(r: Int, c: Int): Int = cells.getOrNull(r)?.getOrNull(c) ?: 0
        fun isClue(r: Int, c: Int): Boolean = clue(r, c) > 0
    }

    fun parseBoard(canon: JsonObject): Board {
        val outer = canon["cells"] as? JsonArray ?: return Board(emptyList())
        val rows = outer.map { rowEl -> (rowEl as? JsonArray)?.map { (it as? JsonPrimitive)?.intOrNull ?: 0 } ?: emptyList() }
        val cols = rows.firstOrNull()?.size ?: 0
        return Board(rows.map { row -> List(cols) { c -> row.getOrElse(c) { 0 } } })
    }

    fun parseBoard(puzzle: Puzzle): Board = parseBoard(puzzle.canonRepr)

    /** The player's states, clue cells always unset (web: fromValues). */
    fun states(board: Board, userValues: Map<String, Int>): Array<IntArray> =
        Array(board.rows) { r ->
            IntArray(board.cols) { c ->
                if (board.isClue(r, c)) UNSET
                else when (val v = userValues[cellKey(c, r)]) {
                    SHADED, DOT -> v
                    else -> UNSET
                }
            }
        }

    override fun shadeGroup(puzzle: Puzzle, col: Int, row: Int): ShadeGroup? =
        if (parseBoard(puzzle).isClue(row, col)) null else ShadeGroup(listOf(col to row))

    private val ORTHO = listOf(1 to 0, -1 to 0, 0 to 1, 0 to -1)

    /** How many cells (r, c) sees, itself included: straight each way while [open] holds (web: seenFrom). */
    private fun seenFrom(board: Board, r: Int, c: Int, open: (Int, Int) -> Boolean): Int {
        var n = 1
        for ((dr, dc) in ORTHO) {
            var y = r + dr
            var x = c + dc
            while (y in 0 until board.rows && x in 0 until board.cols && open(y, x)) {
                n++
                y += dr
                x += dc
            }
        }
        return n
    }

    /** Shaded cells (row, col) that touch another one orthogonally (web: touchingShaded). */
    private fun touchingShaded(states: Array<IntArray>): List<Pair<Int, Int>> = buildList {
        for (r in states.indices) for (c in states[r].indices) {
            if (states[r][c] == SHADED && ORTHO.any { (dr, dc) -> states.getOrNull(r + dr)?.getOrNull(c + dc) == SHADED }) add(r to c)
        }
    }

    /** Connected areas of unshaded cells, in reading order of their first cell (web: unshadedAreas). */
    fun unshadedAreas(states: Array<IntArray>): List<List<Pair<Int, Int>>> {
        val seen = Array(states.size) { BooleanArray(states[it].size) }
        val out = ArrayList<List<Pair<Int, Int>>>()
        for (r in states.indices) for (c in states[r].indices) {
            if (states[r][c] == SHADED || seen[r][c]) continue
            seen[r][c] = true
            val area = arrayListOf(r to c)
            var next = 0
            while (next < area.size) {
                val (y, x) = area[next++]
                for ((dr, dc) in ORTHO) {
                    val s = states.getOrNull(y + dr)?.getOrNull(x + dc) ?: continue
                    if (s == SHADED || seen[y + dr][x + dc]) continue
                    seen[y + dr][x + dc] = true
                    area.add(y + dr to x + dc)
                }
            }
            out.add(area)
        }
        return out
    }

    /** Every number sees that many cells, no shaded cells touch, the unshaded are one area (web: validateKurodoko). */
    fun solved(board: Board, states: Array<IntArray>): Boolean {
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            if (board.isClue(r, c) && seenFrom(board, r, c) { y, x -> states[y][x] != SHADED } != board.clue(r, c)) return false
        }
        return touchingShaded(states).isEmpty() && unshadedAreas(states).size == 1
    }

    /** Cells (row, col) the player's marks already break, for Errors: On (web: brokenCells). */
    fun brokenCells(board: Board, userValues: Map<String, Int>): Set<Pair<Int, Int>> {
        val s = states(board, userValues)
        val out = HashSet<Pair<Int, Int>>(touchingShaded(s))
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            if (!board.isClue(r, c)) continue
            val most = seenFrom(board, r, c) { y, x -> s[y][x] != SHADED }
            val least = seenFrom(board, r, c) { y, x -> s[y][x] == DOT || board.isClue(y, x) }
            if (most < board.clue(r, c) || least > board.clue(r, c)) out.add(r to c)
        }
        val areas = unshadedAreas(s)
        val main = areas.indices.maxByOrNull { areas[it].size } // the first of the largest
        areas.forEachIndexed { i, area -> if (i != main) out.addAll(area) }
        return out
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject {
        val states = states(parseBoard(puzzle), userValues)
        return JsonObject(mapOf("states" to JsonArray(states.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })))
    }

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> {
        val board = parseBoard(puzzle)
        val states = answer["states"] as? JsonArray ?: return emptyMap()
        val out = HashMap<String, Int>()
        states.forEachIndexed { r, rowEl ->
            (rowEl as? JsonArray)?.forEachIndexed { c, el ->
                val v = (el as? JsonPrimitive)?.intOrNull
                if (!board.isClue(r, c) && (v == SHADED || v == DOT)) out[cellKey(c, r)] = v
            }
        }
        return out
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? {
        val board = parseBoard(puzzle)
        val states = SolutionCheck.grid(puzzle.solutionRepr?.get("states"), board.rows, board.cols) ?: return null
        return SolutionCheck.matches(userValues, SolutionCheck.onOff(states, "", SHADED, DOT, rowFirst = false))
    }

    /** Cells without a number shaded or dotted, over all of them (web: kurodokoProgress). */
    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val board = parseBoard(puzzle)
        val states = states(board, userValues)
        var total = 0
        var decided = 0
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            if (board.isClue(r, c)) continue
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
