package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.YajilinEngine.Clue
import com.puzzleplatform.player.puzzle.YajilinEngine.Dir
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/**
 * Yajisan-Kazusan (puzzle type 75). Ports frontend/src/components/yajisanKazusanRules.ts, the
 * extractor (frontend/src/extractors/yajisanKazusan.ts) and progress
 * (frontend/src/progress/yajisanKazusan.ts).
 *
 * canonRepr: { cells: rows x cols of null | { dir, num } }, as Yajilin's, but a clue cell may
 * be shaded, and its clue is then void. In an unshaded cell the number is how many shaded
 * cells lie in the arrow's direction, to the edge; shaded cells never touch orthogonally and
 * the unshaded cells form one connected area.
 *
 * userValues "col,row" -> 1 shaded / 2 dot, through the shared shade/mark tap cycle, clue
 * cells included. answer: { states: rows x cols } (0 unset, 1 shaded, 2 dot).
 */
object YajisanKazusanEngine : ShadeMarkEngine {
    override val puzzleType: Int = 75

    const val UNSET = ShadeCycle.EMPTY
    const val SHADED = ShadeCycle.SHADED
    const val DOT = ShadeCycle.MARKED

    override fun cellKey(col: Int, row: Int): String = "$col,$row"

    /** The clue grid, rectangular (short rows padded with null). */
    data class Board(val cells: List<List<Clue?>>) {
        val rows: Int get() = cells.size
        val cols: Int get() = cells.firstOrNull()?.size ?: 0
        fun clue(r: Int, c: Int): Clue? = cells.getOrNull(r)?.getOrNull(c)
    }

    fun parseBoard(puzzle: Puzzle): Board {
        val rows = YajilinEngine.parseCells(puzzle)
        val cols = rows.firstOrNull()?.size ?: 0
        return Board(rows.map { row -> List(cols) { c -> row.getOrNull(c) } })
    }

    /** The player's states (web: fromValues). */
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

    /** The states from (r, c), itself left out, to the edge in the arrow's direction (web: lineOf). */
    fun lineOf(states: Array<IntArray>, r: Int, c: Int, dir: Dir): List<Int> = when (dir) {
        Dir.UP -> (0 until r).map { states[it][c] }
        Dir.DOWN -> (r + 1 until states.size).map { states[it][c] }
        Dir.LEFT -> (0 until c).map { states[r][it] }
        Dir.RIGHT -> (c + 1 until states[r].size).map { states[r][it] }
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

    /** Every clue in an unshaded cell is right, no shaded cells touch, the unshaded are one area (web: validateYajisanKazusan). */
    fun solved(board: Board, states: Array<IntArray>): Boolean {
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            val clue = board.clue(r, c) ?: continue
            if (states[r][c] != SHADED && lineOf(states, r, c, clue.dir).count { it == SHADED } != clue.num) return false
        }
        return touchingShaded(states).isEmpty() && unshadedAreas(states).size == 1
    }

    /**
     * Cells (row, col) the player's marks already break, for Errors: On (web: brokenCells). A
     * wrong clue counts only once its cell can't be shaded: it has a dot or a shaded neighbour.
     */
    fun brokenCells(board: Board, userValues: Map<String, Int>): Set<Pair<Int, Int>> {
        val s = states(board, userValues)
        val out = HashSet<Pair<Int, Int>>(touchingShaded(s))
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            val clue = board.clue(r, c) ?: continue
            if (s[r][c] == SHADED) continue
            if (s[r][c] != DOT && ORTHO.none { (dr, dc) -> s.getOrNull(r + dr)?.getOrNull(c + dc) == SHADED }) continue
            val line = lineOf(s, r, c, clue.dir)
            if (line.count { it == SHADED } > clue.num || line.count { it != DOT } < clue.num) out.add(r to c)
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

    /** Cells shaded or dotted, over all cells (web: yajisanKazusanProgress). */
    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val all = states(parseBoard(puzzle), userValues).flatMap { it.asIterable() }
        return if (all.isEmpty()) 0.0 else all.count { it != UNSET }.toDouble() / all.size * 100.0
    }

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val board = parseBoard(puzzle)
        return board.rows > 0 && board.cols > 0 && solved(board, states(board, userValues))
    }
}
