package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Middle Loop (puzzle type 76). Ports frontend/src/components/middleLoopRules.ts, the extractor
 * (frontend/src/extractors/middleLoop.ts) and progress (frontend/src/progress/middleLoop.ts).
 *
 * canonRepr: { width, height, dots: [{ dr, dc }] }, dots in doubled coordinates: cell (r, c)
 * has its centre at (2r + 1, 2c + 1); an even coordinate is the line between two cells.
 *
 * userValues and answer are Country Road's: "h:r,c" / "v:r,c" loop segments and "m:r,c" marks
 * (1 ×, 2 •) riding the shared shade/mark tap cycle; answer { edges: { h, v }, marks }. The
 * loop and value helpers are [CountryRoadEngine]'s.
 */
object MiddleLoopEngine : ShadeMarkEngine {
    override val puzzleType: Int = 76

    const val CROSS = CountryRoadEngine.CROSS
    const val DOT = CountryRoadEngine.DOT

    override fun cellKey(col: Int, row: Int): String = CountryRoadEngine.cellKey(col, row)

    fun hKey(r: Int, c: Int): String = CountryRoadEngine.hKey(r, c)

    fun vKey(r: Int, c: Int): String = CountryRoadEngine.vKey(r, c)

    /** A dot at doubled coordinates. */
    data class Dot(val dr: Int, val dc: Int) {
        /** In the middle of a cell, rather than on a line between two. */
        val inCell: Boolean get() = dr % 2 != 0 && dc % 2 != 0
    }

    data class Board(val rows: Int = 0, val cols: Int = 0, val dots: List<Dot> = emptyList())

    fun parseBoard(puzzle: Puzzle): Board = boardFromCanon(puzzle.canonRepr)

    fun boardFromCanon(canon: JsonObject): Board {
        fun int(o: JsonObject, key: String) = (o[key] as? JsonPrimitive)?.intOrNull ?: 0
        return Board(
            int(canon, "height"),
            int(canon, "width"),
            (canon["dots"] as? JsonArray)?.mapNotNull { (it as? JsonObject)?.let { o -> Dot(int(o, "dr"), int(o, "dc")) } } ?: emptyList(),
        )
    }

    fun canonOf(board: Board): JsonObject = JsonObject(
        mapOf(
            "width" to JsonPrimitive(board.cols),
            "height" to JsonPrimitive(board.rows),
            "dots" to JsonArray(board.dots.map { JsonObject(mapOf("dr" to JsonPrimitive(it.dr), "dc" to JsonPrimitive(it.dc))) }),
        )
    )

    /** Is the segment whose middle is at doubled (dr, dc) drawn? */
    private fun drawn(loop: CountryRoadEngine.Loop, dr: Int, dc: Int): Boolean =
        if (dc % 2 == 0) loop.h.getOrNull((dr - 1) / 2)?.getOrNull(dc / 2 - 1) == 1
        else loop.v.getOrNull(dr / 2 - 1)?.getOrNull((dc - 1) / 2) == 1

    private val HORIZONTAL = 0 to 1
    private val VERTICAL = 1 to 0

    /** The ways the line may run through a dot: across the line it sits on, or either way in a cell. */
    private fun axes(dot: Dot): List<Pair<Int, Int>> = when {
        dot.dc % 2 == 0 -> listOf(HORIZONTAL)
        dot.dr % 2 == 0 -> listOf(VERTICAL)
        else -> listOf(HORIZONTAL, VERTICAL)
    }

    /**
     * The line from a dot one way, in whole segments: [reach] is how far it already runs
     * straight, [limit] the most it ever could, short of a turn, a × or the border, and [ends]
     * says it turns where it has got to.
     */
    private class Arm(val reach: Int, val limit: Int, val ends: Boolean)

    /** The segment that a dot between two cells sits on belongs to neither side. */
    private fun arm(board: Board, loop: CountryRoadEngine.Loop, marks: Array<IntArray>?, dot: Dot, sr: Int, sc: Int): Arm {
        val start = if (dot.inCell) 0 else 1
        // The cell k segments along, in doubled coordinates.
        fun row(k: Int) = dot.dr + (start + 2 * k) * sr
        fun col(k: Int) = dot.dc + (start + 2 * k) * sc
        fun turns(k: Int) = drawn(loop, row(k) + sc, col(k) + sr) || drawn(loop, row(k) - sc, col(k) - sr)
        fun open(k: Int): Boolean {
            val (r, c) = row(k) to col(k)
            return r > 0 && c > 0 && r < 2 * board.rows && c < 2 * board.cols && marks?.get((r - 1) / 2)?.get((c - 1) / 2) != CROSS
        }
        var reach = 0
        while (drawn(loop, row(reach) + sr, col(reach) + sc)) reach++
        var limit = 0
        while (open(limit + 1) && !turns(limit)) limit++
        return Arm(reach, limit, turns(reach))
    }

    /** The dot is the middle of a straight part that turns at both ends (web: dotDone). */
    fun dotDone(board: Board, loop: CountryRoadEngine.Loop, dot: Dot): Boolean {
        if (!dot.inCell && !drawn(loop, dot.dr, dot.dc)) return false
        return axes(dot).any { (sr, sc) ->
            val a = arm(board, loop, null, dot, sr, sc)
            val b = arm(board, loop, null, dot, -sr, -sc)
            val straight = a.reach <= a.limit && b.reach <= b.limit && (!dot.inCell || a.reach > 0)
            straight && a.ends && b.ends && a.reach == b.reach
        }
    }

    /** The dot can no longer be the middle of a straight part, whatever else is drawn (web: dotBroken). */
    fun dotBroken(board: Board, loop: CountryRoadEngine.Loop, marks: Array<IntArray>, dot: Dot): Boolean {
        val (dr, dc) = dot
        fun crossed(r: Int, c: Int) = marks.getOrNull((r - 1) / 2)?.getOrNull((c - 1) / 2) == CROSS
        if (dot.inCell && crossed(dr, dc)) return true
        return axes(dot).all { (sr, sc) ->
            if (!dot.inCell && (crossed(dr + sr, dc + sc) || crossed(dr - sr, dc - sc))) return@all true
            val a = arm(board, loop, marks, dot, sr, sc)
            val b = arm(board, loop, marks, dot, -sr, -sc)
            minOf(a.limit, b.limit) < maxOf(a.reach, b.reach, if (dot.inCell) 1 else 0)
        }
    }

    /** One closed loop, and every dot the middle of a straight part of it (web: validateMiddleLoop). */
    fun solved(board: Board, loop: CountryRoadEngine.Loop): Boolean =
        CountryRoadEngine.isSingleLoop(board.rows, board.cols, loop) && board.dots.all { dotDone(board, loop, it) }

    /** What the drawing already breaks: dots, and segments as their value keys (web: Broken). */
    data class Broken(val dots: Set<Dot>, val segments: Set<String>)

    /**
     * Dots that can't be a middle any more, the segments at a cell with three or more, and a
     * closed loop that leaves out a dot or another segment (web: brokenClues).
     */
    fun brokenClues(board: Board, userValues: Map<String, Int>): Broken {
        val rows = board.rows
        val cols = board.cols
        val loop = CountryRoadEngine.loop(rows, cols, userValues)
        val marks = CountryRoadEngine.marks(rows, cols, userValues)
        val deg = CountryRoadEngine.degrees(rows, cols, loop)
        val dots = board.dots.filterTo(HashSet()) { dotBroken(board, loop, marks, it) }

        // Each segment with the two cells it joins.
        class Segment(val key: String, val ends: List<Pair<Int, Int>>)
        val segments = buildList {
            for (r in 0 until rows) for (c in 0 until cols) {
                if (c < cols - 1 && loop.h[r][c] == 1) add(Segment(hKey(r, c), listOf(r to c, r to c + 1)))
                if (r < rows - 1 && loop.v[r][c] == 1) add(Segment(vKey(r, c), listOf(r to c, r + 1 to c)))
            }
        }
        val at = HashMap<Pair<Int, Int>, MutableList<Int>>()
        val red = HashSet<String>()
        segments.forEachIndexed { i, s ->
            for (cell in s.ends) {
                at.getOrPut(cell) { mutableListOf() }.add(i)
                if (deg[cell.first][cell.second] > 2) red.add(s.key)
            }
        }
        val seen = BooleanArray(segments.size)
        for (first in segments.indices) {
            if (seen[first]) continue
            seen[first] = true
            val piece = mutableListOf(first)
            var next = 0
            while (next < piece.size) {
                for (cell in segments[piece[next++]].ends) for (j in at.getValue(cell)) {
                    if (!seen[j]) { seen[j] = true; piece.add(j) }
                }
            }
            val cells = piece.flatMap { segments[it].ends }.toSet()
            if (cells.any { (r, c) -> deg[r][c] != 2 }) continue
            val keys = piece.map { segments[it].key }.toSet()
            val holdsAll = board.dots.all { (dr, dc) ->
                when {
                    dc % 2 == 0 -> hKey((dr - 1) / 2, dc / 2 - 1) in keys
                    dr % 2 == 0 -> vKey(dr / 2 - 1, (dc - 1) / 2) in keys
                    else -> ((dr - 1) / 2 to (dc - 1) / 2) in cells
                }
            }
            if (piece.size < segments.size || !holdsAll) red.addAll(keys)
        }
        return Broken(dots, red)
    }

    /** A dot may sit here: inside the board, and not on a grid corner (web: isDotPlace). */
    fun isDotPlace(rows: Int, cols: Int, dot: Dot): Boolean =
        dot.dr >= 1 && dot.dc >= 1 && dot.dr < 2 * rows && dot.dc < 2 * cols && (dot.dr % 2 == 1 || dot.dc % 2 == 1)

    /** The place for a dot nearest to (x, y), in cells from the top-left corner (web: nearestDotPlace). */
    fun nearestDotPlace(rows: Int, cols: Int, x: Float, y: Float): Dot? {
        if (x < 0 || y < 0 || x > cols || y > rows) return null
        var dr = (2 * y).roundToInt().coerceIn(1, 2 * rows - 1)
        var dc = (2 * x).roundToInt().coerceIn(1, 2 * cols - 1)
        if (dr % 2 == 0 && dc % 2 == 0) {
            // A corner: step to the side the tap leans to most.
            if (abs(2 * x - dc) >= abs(2 * y - dr)) dc += if (2 * x < dc) -1 else 1
            else dr += if (2 * y < dr) -1 else 1
        }
        return Dot(dr, dc)
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject {
        // Country Road reads only the canon's `cells` size; give it a grid of 0s the same shape.
        val board = parseBoard(puzzle)
        val cells = JsonArray(List(board.rows) { JsonArray(List(board.cols) { JsonPrimitive(0) }) })
        return CountryRoadEngine.extractAnswer(puzzle.copy(canonRepr = JsonObject(mapOf("cells" to cells))), userValues)
    }

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> =
        CountryRoadEngine.restoreUserValues(puzzle, answer)

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? {
        val board = parseBoard(puzzle)
        return CountryRoadEngine.matchesLoop(puzzle, board.rows, board.cols, userValues)
    }

    /** Dots done, over all of them (web: middleLoopProgress). */
    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val board = parseBoard(puzzle)
        if (board.dots.isEmpty()) return 0.0
        val loop = CountryRoadEngine.loop(board.rows, board.cols, userValues)
        return board.dots.count { dotDone(board, loop, it) }.toDouble() / board.dots.size * 100.0
    }

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val board = parseBoard(puzzle)
        return solved(board, CountryRoadEngine.loop(board.rows, board.cols, userValues))
    }
}
