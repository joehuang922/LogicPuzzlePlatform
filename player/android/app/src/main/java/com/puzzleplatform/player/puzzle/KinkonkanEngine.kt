package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull

/**
 * Kinkonkan (puzzle type 78). Ports frontend/src/components/kinkonkanRules.ts, the extractor
 * (frontend/src/extractors/kinkonkan.ts) and progress (frontend/src/progress/kinkonkan.ts).
 *
 * canonRepr: { grids: { h, v }, clues: { top, right, bottom, left } }, walls as in Country Road
 * and one string per column or row on each side: "" or a letter and a number ("A2").
 *
 * userValues: "c:r,c" -> 1 "/", 2 "\", 3 • (no mirror). Answer: { mirrors: 0/1/2, marks: 0/1 }.
 */
object KinkonkanEngine : PuzzleEngine {
    override val puzzleType: Int = 78

    const val EMPTY = 0
    const val SLASH = 1
    const val BACKSLASH = 2
    const val DOT = 3

    enum class Side { TOP, RIGHT, BOTTOM, LEFT }

    /** A place outside the border, next to column or row [index]. */
    data class Slot(val side: Side, val index: Int)

    data class Board(
        val h: List<List<Int>>,
        val v: List<List<Int>>,
        val top: List<String>,
        val right: List<String>,
        val bottom: List<String>,
        val left: List<String>,
    ) {
        val rows: Int get() = left.size
        val cols: Int get() = top.size

        /** The walls as Country Road's board, for its room finding and wall editing. */
        val walls: CountryRoadEngine.Board get() = CountryRoadEngine.Board(List(rows) { List(cols) { 0 } }, h, v)

        fun side(side: Side): List<String> = when (side) {
            Side.TOP -> top
            Side.RIGHT -> right
            Side.BOTTOM -> bottom
            Side.LEFT -> left
        }
    }

    data class Clue(val slot: Slot, val letter: Char, val count: Int)

    private val CLUE = Regex("""([A-Z])([0-9]{1,2})""")

    fun parseClue(text: String): Pair<Char, Int>? =
        CLUE.matchEntire(text)?.let { it.groupValues[1][0] to it.groupValues[2].toInt() }

    /** The readable clues, clockwise from the top left. */
    fun cluesOf(board: Board): List<Clue> = Side.entries.flatMap { side ->
        board.side(side).mapIndexedNotNull { i, text -> parseClue(text)?.let { (letter, count) -> Clue(Slot(side, i), letter, count) } }
    }

    fun cellKey(r: Int, c: Int): String = "c:$r,$c"

    fun parseBoard(puzzle: Puzzle): Board = boardFromCanon(puzzle.canonRepr)

    fun boardFromCanon(canon: JsonObject): Board {
        val grids = canon["grids"] as? JsonObject
        val clues = canon["clues"] as? JsonObject
        return Board(
            intGrid(grids?.get("h")), intGrid(grids?.get("v")),
            strings(clues?.get("top")), strings(clues?.get("right")), strings(clues?.get("bottom")), strings(clues?.get("left")),
        )
    }

    fun canonOf(board: Board): JsonObject {
        fun list(side: List<String>) = JsonArray(side.map { JsonPrimitive(it) })
        return JsonObject(
            mapOf(
                "grids" to JsonObject(mapOf("h" to jsonGrid(board.h), "v" to jsonGrid(board.v))),
                "clues" to JsonObject(
                    mapOf("top" to list(board.top), "right" to list(board.right), "bottom" to list(board.bottom), "left" to list(board.left)),
                ),
            )
        )
    }

    private fun jsonGrid(g: List<List<Int>>) = JsonArray(g.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })

    private fun intGrid(el: JsonElement?): List<List<Int>> =
        (el as? JsonArray)?.map { row -> (row as? JsonArray)?.map { (it as? JsonPrimitive)?.intOrNull ?: 0 } ?: emptyList() }
            ?: emptyList()

    private fun strings(el: JsonElement?): List<String> =
        (el as? JsonArray)?.map { (it as? JsonPrimitive)?.contentOrNull ?: "" } ?: emptyList()

    fun cells(rows: Int, cols: Int, userValues: Map<String, Int>): Array<IntArray> =
        Array(rows) { r -> IntArray(cols) { c -> userValues[cellKey(r, c)]?.takeIf { it in SLASH..DOT } ?: EMPTY } }

    private fun isMirror(x: Int) = x == SLASH || x == BACKSLASH

    /**
     * Light sent into the grid from a slot: the (row, col) cells it passes, its reflections, and
     * where it leaves (null when it was stopped on the way).
     */
    data class Light(val cells: List<Pair<Int, Int>>, val count: Int, val exit: Slot?)

    /**
     * Follows light from a slot through the mirrors. It always leaves the grid: its way is the
     * same both ways round, so it can't fall into a ring. It ends early at the first cell for
     * which [stop] holds.
     */
    fun traceLight(cells: Array<IntArray>, from: Slot, stop: (Int, Int) -> Boolean = { _, _ -> false }): Light {
        val rows = cells.size
        val cols = cells[0].size
        var r = when (from.side) { Side.TOP -> 0; Side.BOTTOM -> rows - 1; else -> from.index }
        var c = when (from.side) { Side.LEFT -> 0; Side.RIGHT -> cols - 1; else -> from.index }
        var dr = when (from.side) { Side.TOP -> 1; Side.BOTTOM -> -1; else -> 0 }
        var dc = when (from.side) { Side.LEFT -> 1; Side.RIGHT -> -1; else -> 0 }
        val path = mutableListOf<Pair<Int, Int>>()
        var count = 0
        while (r in 0 until rows && c in 0 until cols) {
            if (stop(r, c)) return Light(path, count, null)
            path.add(r to c)
            if (isMirror(cells[r][c])) {
                val sign = if (cells[r][c] == SLASH) -1 else 1
                val turned = sign * dc
                dc = sign * dr
                dr = turned
                count++
            }
            r += dr
            c += dc
        }
        val exit = when {
            r < 0 -> Slot(Side.TOP, c)
            r >= rows -> Slot(Side.BOTTOM, c)
            c < 0 -> Slot(Side.LEFT, r)
            else -> Slot(Side.RIGHT, r)
        }
        return Light(path, count, exit)
    }

    /**
     * The light of one clue for the "Show light" option. [joined]: it comes out at the other clue
     * with its letter. [second]: another letter's light runs the same way backwards and is drawn
     * below this one.
     */
    data class ClueLight(
        val letter: Char,
        val from: Slot,
        val exit: Slot,
        val cells: List<Pair<Int, Int>>,
        val count: Int,
        val joined: Boolean,
        val second: Boolean,
    )

    /** Every clue's light with the mirrors so far; once for a letter whose two clues are joined. */
    fun clueLights(board: Board, cells: Array<IntArray>, letter: Char? = null): List<ClueLight> {
        val clues = cluesOf(board)
        val at = clues.associate { it.slot to it.letter }
        val out = mutableListOf<ClueLight>()
        for (clue in clues) {
            if (letter != null && clue.letter != letter) continue
            val light = traceLight(cells, clue.slot)
            val exit = light.exit ?: continue
            val joined = at[exit] == clue.letter
            val back = out.any { it.from == exit }
            if (joined && back) continue
            out.add(ClueLight(clue.letter, clue.slot, exit, light.cells, light.count, joined, back))
        }
        return out
    }

    /** Room id per cell, and the mirrors in each room. */
    private fun roomMirrors(board: Board, cells: Array<IntArray>): Pair<Array<IntArray>, IntArray> {
        val (ids, count) = CountryRoadEngine.rooms(board.walls)
        val mirrors = IntArray(count)
        for (r in ids.indices) for (c in ids[r].indices) if (isMirror(cells[r][c])) mirrors[ids[r][c]]++
        return ids to mirrors
    }

    /** One mirror in every room, and every clue's light reaches its twin in its number of turns. */
    fun solved(board: Board, cells: Array<IntArray>): Boolean {
        if (board.rows == 0 || board.cols == 0) return false
        if (roomMirrors(board, cells).second.any { it != 1 }) return false
        val clues = cluesOf(board)
        val at = clues.associate { it.slot to it.letter }
        return clues.all { clue ->
            val light = traceLight(cells, clue.slot)
            light.count == clue.count && at[light.exit] == clue.letter
        }
    }

    /** Mirrors sharing a room and the dots of a room with no cell left; clues whose light is wrong. */
    data class Broken(val cells: Set<Pair<Int, Int>>, val clues: Set<Slot>)

    /**
     * What the decided cells already break (web: brokenClues). A cell is decided when it has a
     * mirror or a dot, or its room has a mirror. Light counts as far as it runs through decided
     * cells.
     */
    fun brokenClues(board: Board, cells: Array<IntArray>): Broken {
        val (ids, mirrors) = roomMirrors(board, cells)
        val open = IntArray(mirrors.size)
        for (r in ids.indices) for (c in ids[r].indices) if (cells[r][c] != DOT) open[ids[r][c]]++
        val bad = buildSet {
            for (r in ids.indices) for (c in ids[r].indices) {
                val id = ids[r][c]
                if (open[id] == 0 || (mirrors[id] > 1 && isMirror(cells[r][c]))) add(r to c)
            }
        }
        val clues = cluesOf(board)
        val at = clues.associate { it.slot to it.letter }
        val wrong = clues.filter { clue ->
            val light = traceLight(cells, clue.slot) { r, c -> cells[r][c] == EMPTY && mirrors[ids[r][c]] == 0 }
            light.count > clue.count || (light.exit != null && (light.count != clue.count || at[light.exit] != clue.letter))
        }
        return Broken(bad, wrong.map { it.slot }.toSet())
    }

    private fun cells(puzzle: Puzzle, userValues: Map<String, Int>): Pair<Board, Array<IntArray>> {
        val board = parseBoard(puzzle)
        return board to cells(board.rows, board.cols, userValues)
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject {
        val (_, cells) = cells(puzzle, userValues)
        return JsonObject(
            mapOf(
                "mirrors" to jsonGrid(cells.map { row -> row.map { if (it == DOT) 0 else it } }),
                "marks" to jsonGrid(cells.map { row -> row.map { if (it == DOT) 1 else 0 } }),
            )
        )
    }

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> = buildMap {
        val board = parseBoard(puzzle)
        val mirrors = intGrid(answer["mirrors"])
        val marks = intGrid(answer["marks"])
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            val x = mirrors.getOrNull(r)?.getOrNull(c) ?: 0
            if (isMirror(x)) put(cellKey(r, c), x)
            else if (marks.getOrNull(r)?.getOrNull(c) == 1) put(cellKey(r, c), DOT)
        }
    }

    /** A mirror must be the solution's; a • must be a cell without one. */
    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? {
        val board = parseBoard(puzzle)
        val sol = SolutionCheck.grid(puzzle.solutionRepr?.get("mirrors"), board.rows, board.cols) ?: return null
        return SolutionCheck.matches(userValues) { key, value ->
            val (r, c) = SolutionCheck.pair(key, "c:") ?: return@matches null
            if (value !in SLASH..DOT) return@matches null
            (sol.getOrNull(r)?.getOrNull(c) ?: 0) == (if (value == DOT) 0 else value)
        }
    }

    /** Rooms with exactly one mirror, over all rooms. */
    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val (board, cells) = cells(puzzle, userValues)
        val mirrors = roomMirrors(board, cells).second
        return if (mirrors.isEmpty()) 0.0 else mirrors.count { it == 1 }.toDouble() / mirrors.size * 100.0
    }

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val (board, cells) = cells(puzzle, userValues)
        return solved(board, cells)
    }
}
