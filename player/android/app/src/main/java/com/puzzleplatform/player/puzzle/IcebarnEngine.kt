package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.CountryRoadEngine.Loop
import com.puzzleplatform.player.puzzle.CountryRoadEngine.hKey
import com.puzzleplatform.player.puzzle.CountryRoadEngine.vKey
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull

/**
 * Icebarn (puzzle type 79). Ports frontend/src/components/icebarnRules.ts, the extractor
 * (frontend/src/extractors/icebarn.ts) and progress (frontend/src/progress/icebarn.ts).
 *
 * canonRepr: { cells, arrows: { h, v }, in, out }: cells 0 white / 1 ice; arrows h rows x
 * (cols-1) 0 none, 1 right, 2 left and v (rows-1) x cols 0 none, 1 down, 2 up; in and out
 * { side, index } on the border.
 *
 * userValues and answer are Country Road's: "h:r,c" / "v:r,c" line segments and "m:r,c" marks
 * (1 ×, 2 •) riding the shared shade/mark tap cycle; answer { edges: { h, v }, marks }.
 */
object IcebarnEngine : ShadeMarkEngine {
    override val puzzleType: Int = 79

    const val ICE = 1

    /** An arrow's way: along its row or column (right, down), or back (left, up). */
    const val ALONG = 1
    const val BACK = 2

    /** In the order of the directions: up, right, down, left. The opposite of d is d xor 2. */
    enum class Side(val key: String) { TOP("top"), RIGHT("right"), BOTTOM("bottom"), LEFT("left") }

    /** [index] is the column for the top and bottom, the row for the left and right. */
    data class Opening(val side: Side, val index: Int) {
        /** The cell it leads to, (row, col). */
        fun cell(rows: Int, cols: Int): Pair<Int, Int> = when (side) {
            Side.TOP -> 0 to index
            Side.BOTTOM -> rows - 1 to index
            Side.LEFT -> index to 0
            Side.RIGHT -> index to cols - 1
        }
    }

    data class Board(
        val cells: List<List<Int>>,
        val h: List<List<Int>>,
        val v: List<List<Int>>,
        val entry: Opening,
        val out: Opening,
    ) {
        val rows: Int get() = cells.size
        val cols: Int get() = cells.firstOrNull()?.size ?: 0

        fun isIce(r: Int, c: Int): Boolean = cells.getOrNull(r)?.getOrNull(c) == ICE

        /** Every arrow's segment. */
        val arrowKeys: List<String> by lazy {
            buildList {
                h.forEachIndexed { r, row -> row.forEachIndexed { c, x -> if (x != 0) add(hKey(r, c)) } }
                v.forEachIndexed { r, row -> row.forEachIndexed { c, x -> if (x != 0) add(vKey(r, c)) } }
            }
        }
    }

    /** The stubs through the border count as segments with these keys. */
    const val IN = "in"
    const val OUT = "out"

    private val DR = intArrayOf(-1, 0, 1, 0)
    private val DC = intArrayOf(0, 1, 0, -1)

    override fun cellKey(col: Int, row: Int): String = CountryRoadEngine.cellKey(col, row)

    fun parseBoard(puzzle: Puzzle): Board = boardFromCanon(puzzle.canonRepr)

    fun boardFromCanon(canon: JsonObject): Board {
        val arrows = canon["arrows"] as? JsonObject
        return Board(intGrid(canon["cells"]), intGrid(arrows?.get("h")), intGrid(arrows?.get("v")), opening(canon["in"]), opening(canon["out"]))
    }

    fun canonOf(board: Board): JsonObject {
        fun grid(g: List<List<Int>>) = JsonArray(g.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })
        fun place(o: Opening) = JsonObject(mapOf("side" to JsonPrimitive(o.side.key), "index" to JsonPrimitive(o.index)))
        return JsonObject(
            mapOf(
                "cells" to grid(board.cells),
                "arrows" to JsonObject(mapOf("h" to grid(board.h), "v" to grid(board.v))),
                "in" to place(board.entry),
                "out" to place(board.out),
            )
        )
    }

    private fun opening(el: JsonElement?): Opening {
        val o = el as? JsonObject
        val side = (o?.get("side") as? JsonPrimitive)?.contentOrNull
        return Opening(Side.entries.firstOrNull { it.key == side } ?: Side.TOP, (o?.get("index") as? JsonPrimitive)?.intOrNull ?: 0)
    }

    private fun intGrid(el: JsonElement?): List<List<Int>> =
        (el as? JsonArray)?.map { row -> (row as? JsonArray)?.map { (it as? JsonPrimitive)?.intOrNull ?: 0 } ?: emptyList() }
            ?: emptyList()

    fun line(board: Board, userValues: Map<String, Int>): Loop = CountryRoadEngine.loop(board.rows, board.cols, userValues)

    /** What touches each cell up, right, down and left: a drawn segment, a stub, or null. */
    private fun sidesOf(board: Board, line: Loop): List<List<Array<String?>>> {
        val sides = List(board.rows) { r ->
            List(board.cols) { c ->
                arrayOf(
                    if (line.v.getOrNull(r - 1)?.getOrNull(c) == 1) vKey(r - 1, c) else null,
                    if (line.h.getOrNull(r)?.getOrNull(c) == 1) hKey(r, c) else null,
                    if (line.v.getOrNull(r)?.getOrNull(c) == 1) vKey(r, c) else null,
                    if (line.h.getOrNull(r)?.getOrNull(c - 1) == 1) hKey(r, c - 1) else null,
                )
            }
        }
        for ((key, place) in listOf(IN to board.entry, OUT to board.out)) {
            val (r, c) = place.cell(board.rows, board.cols)
            sides.getOrNull(r)?.getOrNull(c)?.set(place.side.ordinal, key)
        }
        return sides
    }

    /** One segment as the line passes it: out of a cell in direction [d] (up, right, down, left). */
    data class Step(val key: String, val d: Int)

    /**
     * A stretch of line that can only be passed in one go, either way round. [way]: 1 = the
     * arrows, IN and OUT on it point along [steps], -1 = against, 0 = there are none or, when
     * [torn], they don't agree.
     */
    private class Strand(val steps: List<Step>, val closed: Boolean, val way: Int, val torn: Boolean) {
        val joinsInToOut: Boolean get() = setOf(steps.first().key, steps.last().key) == setOf(IN, OUT)
    }

    private fun rowCol(key: String): Pair<Int, Int> = key.substring(2).split(",").let { it[0].toInt() to it[1].toInt() }

    /** 1 / -1: a step goes with / against the arrow, IN or OUT on it; 0: nothing there. */
    private fun agrees(board: Board, step: Step): Int {
        if (step.key == IN) return if (Side.entries[step.d xor 2] == board.entry.side) 1 else -1
        if (step.key == OUT) return if (Side.entries[step.d] == board.out.side) 1 else -1
        val (r, c) = rowCol(step.key)
        val arrow = (if (step.key[0] == 'h') board.h else board.v)[r][c]
        if (arrow == 0) return 0
        return if ((arrow == ALONG) == (step.d == 1 || step.d == 2)) 1 else -1
    }

    /**
     * The drawing cut into strands. The line goes straight on through ice, and through a white
     * cell with two segments; it stops at a loose end, a branch, or a turn on ice.
     */
    private fun strandsOf(board: Board, sides: List<List<Array<String?>>>): List<Strand> {
        /** Having come into a cell in direction d, the direction the line leaves it in. */
        fun onward(r: Int, c: Int, d: Int): Int? {
            val here = sides[r][c]
            if (board.isIce(r, c)) return if (here[d] != null) d else null
            return (0..3).filter { it != (d xor 2) && here[it] != null }.singleOrNull()
        }
        val seen = HashSet<String>()
        /** The steps after leaving a cell in direction d, until the line stops or is back at [first]. */
        fun follow(r0: Int, c0: Int, d0: Int, first: String): Pair<List<Step>, Boolean> {
            val steps = mutableListOf<Step>()
            var (r, c, d) = Triple(r0, c0, d0)
            while (true) {
                r += DR[d]
                c += DC[d]
                if (r !in 0 until board.rows || c !in 0 until board.cols) return steps to false
                d = onward(r, c, d) ?: return steps to false
                val key = sides[r][c][d]!!
                if (key == first) return steps to true
                seen.add(key)
                steps.add(Step(key, d))
            }
        }
        return buildList {
            for (r in 0 until board.rows) for (c in 0 until board.cols) for (d in 0..3) {
                val key = sides[r][c][d] ?: continue
                if (!seen.add(key)) continue
                val (ahead, closed) = follow(r, c, d, key)
                val behind = if (closed) emptyList() else follow(r + DR[d], c + DC[d], d xor 2, key).first
                val steps = behind.reversed().map { Step(it.key, it.d xor 2) } + Step(key, d) + ahead
                val ways = steps.map { agrees(board, it) }.filter { it != 0 }.toSet()
                add(Strand(steps, closed, ways.singleOrNull() ?: 0, ways.size > 1))
            }
        }
    }

    /** The ice areas: orthogonally joined ice cells, (row, col). */
    fun iceAreas(board: Board): List<List<Pair<Int, Int>>> {
        val seen = HashSet<Pair<Int, Int>>()
        return buildList {
            for (r in 0 until board.rows) for (c in 0 until board.cols) {
                if (!board.isIce(r, c) || !seen.add(r to c)) continue
                val area = mutableListOf(r to c)
                var next = 0
                while (next < area.size) {
                    val (y, x) = area[next++]
                    for (d in 0..3) {
                        val cell = y + DR[d] to x + DC[d]
                        if (board.isIce(cell.first, cell.second) && seen.add(cell)) area.add(cell)
                    }
                }
                add(area)
            }
        }
    }

    /** One line from IN to OUT, through every ice area and along every arrow, and nothing else (web: validateIcebarn). */
    fun solved(board: Board, line: Loop): Boolean {
        if (board.rows == 0 || board.cols == 0) return false
        val sides = sidesOf(board, line)
        val whole = strandsOf(board, sides).singleOrNull() ?: return false
        if (!whole.joinsInToOut || whole.torn) return false
        val on = whole.steps.map { it.key }.toSet()
        return on.containsAll(board.arrowKeys) && iceAreas(board).all { area -> area.any { (r, c) -> sides[r][c].any { it != null } } }
    }

    /** The drawn segments whose direction IN, OUT or an arrow on their stretch of line settles (web: knownDirections). */
    fun knownDirections(board: Board, line: Loop): List<Step> =
        strandsOf(board, sidesOf(board, line)).filter { it.way != 0 }
            .flatMap { s -> s.steps.map { if (s.way == 1) it else Step(it.key, it.d xor 2) } }
            .filter { it.key != IN && it.key != OUT }

    /** What the drawing already breaks; [arrows] has "in" / "out" for the tags (web: Broken). */
    data class Broken(val segments: Set<String>, val arrows: Set<String>, val ice: Set<Pair<Int, Int>>)

    /**
     * Branches, turns on ice, closed loops, arrows (and tags) that disagree on one stretch of
     * line, and, once IN and OUT are joined, whatever that line misses (web: brokenClues).
     */
    fun brokenClues(board: Board, line: Loop): Broken {
        val sides = sidesOf(board, line)
        val strands = strandsOf(board, sides)
        val segments = HashSet<String>()
        val arrows = HashSet<String>()
        val ice = HashSet<Pair<Int, Int>>()
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            val here = sides[r][c]
            val on = here.filterNotNull()
            val turns = on.size == 2 && (here[0] == null) != (here[2] == null)
            if (if (board.isIce(r, c)) turns else on.size > 2) segments.addAll(on)
        }
        for (strand in strands) {
            if (strand.closed) segments.addAll(strand.steps.map { it.key })
            if (strand.torn) arrows.addAll(strand.steps.filter { agrees(board, it) != 0 }.map { it.key })
        }
        strands.firstOrNull { it.joinsInToOut }?.let { whole ->
            val on = whole.steps.map { it.key }.toSet()
            strands.filter { it !== whole }.forEach { s -> segments.addAll(s.steps.map { it.key }) }
            arrows.addAll(board.arrowKeys.filter { it !in on })
            for (area in iceAreas(board)) if (area.none { (r, c) -> sides[r][c].any { it in on } }) ice.addAll(area)
        }
        return Broken(segments - IN - OUT, arrows, ice)
    }

    /** Two arrows (IN and OUT included) into, or out of, one white cell: (into, cell). For authoring. */
    fun clashes(board: Board): List<Pair<Boolean, Pair<Int, Int>>> {
        fun on(g: List<List<Int>>) = Array(g.size) { r -> IntArray(g[r].size) { c -> if (g[r][c] != 0) 1 else 0 } }
        val sides = sidesOf(board, Loop(on(board.h), on(board.v)))
        return buildList {
            for (r in 0 until board.rows) for (c in 0 until board.cols) {
                if (board.isIce(r, c)) continue
                val ways = sides[r][c].mapIndexedNotNull { d, key -> key?.let { agrees(board, Step(it, d)) } }
                if (ways.count { it == -1 } > 1) add(true to (r to c))
                if (ways.count { it == 1 } > 1) add(false to (r to c))
            }
        }
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject =
        CountryRoadEngine.extractAnswer(puzzle, userValues)

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> =
        CountryRoadEngine.restoreUserValues(puzzle, answer)

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? =
        CountryRoadEngine.matchesSolution(puzzle, userValues)

    /** Arrows with a segment through them and ice areas with a segment in them, over all (web: icebarnProgress). */
    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val board = parseBoard(puzzle)
        val areas = iceAreas(board)
        val all = board.arrowKeys.size + areas.size
        if (all == 0) return 0.0
        val degrees = CountryRoadEngine.degrees(board.rows, board.cols, line(board, userValues))
        val done = board.arrowKeys.count { userValues[it] == 1 } + areas.count { area -> area.any { (r, c) -> degrees[r][c] > 0 } }
        return done.toDouble() / all * 100.0
    }

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val board = parseBoard(puzzle)
        return solved(board, line(board, userValues))
    }
}
