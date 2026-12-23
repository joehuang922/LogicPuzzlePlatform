package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull

/**
 * Color Nonogram (カラーロジック, puzzle type 71). Ports
 * frontend/src/components/colorNonogramRules.ts; keep the two in step.
 *
 * canonRepr: { palette: string[], rowClues, colClues: {count, color}[][] }, `color` being a
 * 1-based palette index and [] a line with nothing to paint.
 *
 * answer: { cells } — rows x cols; 0 unset, 1..n that palette color, -1 crossed. User
 * values are the same marks keyed "col,row".
 */
object ColorNonogramEngine : PuzzleEngine {
    override val puzzleType: Int = 71

    const val UNSET = 0

    /** A cell marked as empty. Colors are 1..n. */
    const val CROSSED = -1

    const val MAX_COLORS = 8

    /** A color a palette can hold: its cell and digit colors (ARGB) and its clue-text letter. */
    data class Ink(val name: String, val argb: Int, val textArgb: Int, val letter: Char)

    private const val LIGHT = 0xFFFEFEFE.toInt()
    private const val DARK = 0xFF1C1C1C.toInt()

    /** Every ink, in palette order. Drawn as they are: themes never recolor them. */
    val INKS: List<Ink> = listOf(
        Ink("black", 0xFF2E2E2E.toInt(), LIGHT, 'k'),
        Ink("red", 0xFFD9363E.toInt(), LIGHT, 'r'),
        Ink("orange", 0xFFF28C38.toInt(), DARK, 'o'),
        Ink("yellow", 0xFFF7D32E.toInt(), DARK, 'y'),
        Ink("green", 0xFF3A9A55.toInt(), LIGHT, 'g'),
        Ink("blue", 0xFF2F6FD0.toInt(), LIGHT, 'b'),
        Ink("purple", 0xFF8449A8.toInt(), LIGHT, 'p'),
        Ink("pink", 0xFFF49AC1.toInt(), DARK, 'i'),
        Ink("brown", 0xFF8A5A35.toInt(), LIGHT, 'n'),
        Ink("gray", 0xFFA3A3A3.toInt(), DARK, 'a'),
    )
    private val UNKNOWN_INK = Ink("?", 0xFFFF00FF.toInt(), LIGHT, '?')

    /** [count] cells of palette color [color] (1-based). */
    data class Run(val count: Int, val color: Int)

    data class Board(
        val palette: List<String> = emptyList(),
        val rowClues: List<List<Run>> = emptyList(),
        val colClues: List<List<Run>> = emptyList(),
    ) {
        val rows: Int get() = rowClues.size
        val cols: Int get() = colClues.size

        /** The ink of palette number [color]. */
        fun ink(color: Int): Ink = INKS.find { it.name == palette.getOrNull(color - 1) } ?: UNKNOWN_INK
    }

    fun parseBoard(puzzle: Puzzle): Board = parseBoard(puzzle.canonRepr)

    fun parseBoard(canon: JsonObject): Board {
        fun lines(el: JsonElement?): List<List<Run>> = (el as? JsonArray)?.map { line ->
            (line as? JsonArray)?.mapNotNull { run ->
                val o = run as? JsonObject ?: return@mapNotNull null
                val count = (o["count"] as? JsonPrimitive)?.intOrNull ?: return@mapNotNull null
                val color = (o["color"] as? JsonPrimitive)?.intOrNull ?: return@mapNotNull null
                Run(count, color)
            } ?: emptyList()
        } ?: emptyList()
        val palette = (canon["palette"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull } ?: emptyList()
        return Board(palette, lines(canon["rowClues"]), lines(canon["colClues"]))
    }

    private fun isMark(board: Board, v: Int?): Boolean = v == CROSSED || (v != null && v in 1..board.palette.size)

    /** The board's marks, [row][col]; anything that isn't a mark is unset. */
    fun marks(board: Board, values: Map<String, Int>): List<IntArray> = List(board.rows) { r ->
        IntArray(board.cols) { c -> values["$c,$r"]?.takeIf { isMark(board, it) } ?: UNSET }
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject = JsonObject(
        mapOf(
            "cells" to JsonArray(marks(parseBoard(puzzle), userValues).map { row -> JsonArray(row.map { JsonPrimitive(it) }) }),
        ),
    )

    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val cells = marks(parseBoard(puzzle), userValues)
        val total = cells.sumOf { it.size }
        return if (total == 0) 0.0 else cells.sumOf { row -> row.count { it != UNSET } } * 100.0 / total
    }

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> {
        val board = parseBoard(puzzle)
        val cells = answer["cells"] as? JsonArray ?: return emptyMap()
        return buildMap {
            for (r in 0 until board.rows) for (c in 0 until board.cols) {
                val v = ((cells.getOrNull(r) as? JsonArray)?.getOrNull(c) as? JsonPrimitive)?.intOrNull
                if (v != null && isMark(board, v)) put("$c,$r", v)
            }
        }
    }

    /** The runs painted in a line of marks. */
    fun runsOf(line: IntArray): List<Run> {
        val out = mutableListOf<Run>()
        for ((i, v) in line.withIndex()) {
            if (v < 1) continue
            if (i > 0 && line[i - 1] == v) out[out.lastIndex] = Run(out.last().count + 1, v) else out += Run(1, v)
        }
        return out
    }

    /** Every line's painted runs are exactly its clue; unset cells count as empty. */
    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val board = parseBoard(puzzle)
        val cells = marks(board, userValues)
        if (cells.none { row -> row.any { it > 0 } }) return false
        return board.rowClues.withIndex().all { (r, clue) -> runsOf(cells[r]) == clue } &&
            board.colClues.withIndex().all { (c, clue) -> runsOf(IntArray(board.rows) { cells[it][c] }) == clue }
    }

    /** The stored solution, [row][col] of 0 (empty) or a color; null when absent or misshapen. */
    fun parseSolution(puzzle: Puzzle): Array<IntArray>? {
        val board = parseBoard(puzzle)
        val cells = puzzle.solutionRepr?.get("cells") as? JsonArray ?: return null
        if (cells.size != board.rows) return null
        return Array(board.rows) { r ->
            val row = cells[r] as? JsonArray ?: return null
            if (row.size != board.cols) return null
            IntArray(board.cols) { c -> (row[c] as? JsonPrimitive)?.intOrNull ?: return null }
        }
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? {
        val solution = parseSolution(puzzle) ?: return null
        val cells = marks(parseBoard(puzzle), userValues)
        return solution.withIndex().all { (r, row) ->
            row.withIndex().all { (c, want) -> cells[r][c] == UNSET || cells[r][c] == if (want == 0) CROSSED else want }
        }
    }

    /** The picture in its colors; crossed cells white and unmarked ones grey, as Nonogram's. */
    override fun renderThumbnail(puzzle: Puzzle, answer: JsonObject): PuzzleThumbnail? {
        val board = parseBoard(puzzle)
        if (board.rows == 0 || board.cols == 0) return null
        val cells = marks(board, restoreUserValues(puzzle, answer))
        return PuzzleThumbnail(board.cols, board.rows, IntArray(board.rows * board.cols) { i ->
            when (val v = cells[i / board.cols][i % board.cols]) {
                UNSET -> 0xFFD9D9D9.toInt()
                CROSSED -> 0xFFFFFFFF.toInt()
                else -> board.ink(v).argb
            }
        })
    }

    // --- painting ----------------------------------------------------------------------

    /** What one drag does: cells holding [from] (null = any mark) become [to]. */
    data class Stroke(val from: Int?, val to: Int) {
        fun apply(mark: Int): Int = if (from == null || from == mark) to else mark
    }

    /**
     * The stroke of a drag with [tool] (a color, [CROSSED], or [UNSET] for the eraser) that
     * starts on a cell holding [mark]. Painting fills unset cells only, so it never
     * overwrites an answered cell; starting on the tool's own mark clears only that mark.
     */
    fun strokeFor(tool: Int, mark: Int): Stroke = when (tool) {
        UNSET -> Stroke(null, UNSET)
        mark -> Stroke(tool, UNSET)
        else -> Stroke(UNSET, tool)
    }
}
