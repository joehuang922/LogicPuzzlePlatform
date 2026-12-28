package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonObject

/**
 * Double L-Ring (type 68) rules, a port of frontend/src/components/doubleLRingRules.ts.
 * Pure, so it's unit-testable.
 *
 * L-Ring's arrows with two closed loops that may cross each other. A crossing is a cell
 * with all four segments; both lines go straight through it. A loop may cross only the
 * other loop, never itself. [LRingRules.armLength] already walks straight through a
 * crossing, so arrows and progress are L-Ring's.
 */
object DoubleLRingRules {
    private val DIRS = listOf(-1 to 0, 0 to 1, 1 to 0, 0 to -1)

    /** The segment leaving (r, c) one step along (dr, dc), as a Masyu key. */
    private fun segFrom(r: Int, c: Int, dr: Int, dc: Int): String =
        if (dr == 0) MasyuEngine.hKey(r, if (dc > 0) c else c - 1)
        else MasyuEngine.vKey(if (dr > 0) r else r - 1, c)

    private fun on(e: MasyuEngine.Edges, key: String): Boolean {
        val (r, c) = key.substring(2).split(",").map { it.toInt() }
        return if (key.startsWith("h:")) e.h.getOrNull(r)?.getOrNull(c) == 1 else e.v.getOrNull(r)?.getOrNull(c) == 1
    }

    fun degree(e: MasyuEngine.Edges, r: Int, c: Int): Int = DIRS.count { (dr, dc) -> on(e, segFrom(r, c, dr, dc)) }

    /** True when (r, c) has all four segments. */
    fun isCrossing(e: MasyuEngine.Edges, r: Int, c: Int): Boolean = degree(e, r, c) == 4

    data class Strand(val segments: List<String>, val closed: Boolean, val selfCrossing: Boolean)

    /**
     * Trace every line, going straight through crossings and following the other segment
     * through a 2-segment cell. A strand stops at a cell with 1 or 3 segments.
     */
    fun traceStrands(e: MasyuEngine.Edges, rows: Int, cols: Int): List<Strand> {
        val all = buildList {
            e.h.forEachIndexed { r, row -> row.forEachIndexed { c, x -> if (x == 1) add(MasyuEngine.hKey(r, c)) } }
            e.v.forEachIndexed { r, row -> row.forEachIndexed { c, x -> if (x == 1) add(MasyuEngine.vKey(r, c)) } }
        }
        val strandOf = HashMap<String, Int>()
        val strands = mutableListOf<Strand>()

        // Walk on from cell (r0, c0), entered moving (dr0, dc0); true when back at the start.
        fun walk(r0: Int, c0: Int, dr0: Int, dc0: Int, id: Int, out: MutableList<String>): Boolean {
            var r = r0
            var c = c0
            var dr = dr0
            var dc = dc0
            repeat(rows * cols * 4 + 1) {
                if (r !in 0 until rows || c !in 0 until cols) return false
                val deg = degree(e, r, c)
                val next = when (deg) {
                    4 -> dr to dc
                    2 -> DIRS.firstOrNull { (ndr, ndc) -> !(ndr == -dr && ndc == -dc) && on(e, segFrom(r, c, ndr, ndc)) }
                    else -> null
                } ?: return false
                val ns = segFrom(r, c, next.first, next.second)
                if (strandOf[ns] == id) return true
                strandOf[ns] = id
                out.add(ns)
                r += next.first
                c += next.second
                dr = next.first
                dc = next.second
            }
            return false
        }

        for (start in all) {
            if (start in strandOf) continue
            val id = strands.size
            strandOf[start] = id
            val (r, c) = start.substring(2).split(",").map { it.toInt() }
            val horizontal = start.startsWith("h:")
            val forward = mutableListOf<String>()
            val closed = if (horizontal) walk(r, c + 1, 0, 1, id, forward) else walk(r + 1, c, 1, 0, id, forward)
            val backward = mutableListOf<String>()
            if (!closed) {
                if (horizontal) walk(r, c, 0, -1, id, backward) else walk(r, c, -1, 0, id, backward)
            }
            strands.add(Strand(backward.reversed() + start + forward, closed, false))
        }

        // A crossing whose horizontal and vertical lines are the same strand.
        for (r in 0 until rows) for (c in 0 until cols) {
            if (!isCrossing(e, r, c)) continue
            val a = strandOf[segFrom(r, c, 0, 1)]
            if (a != null && a == strandOf[segFrom(r, c, 1, 0)]) strands[a] = strands[a].copy(selfCrossing = true)
        }
        return strands
    }

    /** Live error marks: cells with 3 segments, and segments of loops drawn red. */
    data class Errors(val badCells: List<Pair<Int, Int>>, val badSegments: Set<String>)

    fun errors(cells: List<List<Int>>, e: MasyuEngine.Edges): Errors {
        val rows = cells.size
        val cols = cells.maxOfOrNull { it.size } ?: 0
        val badCells = buildList {
            for (r in 0 until rows) for (c in 0 until cols) if (degree(e, r, c) == 3) add(r to c)
        }
        val strands = traceStrands(e, rows, cols)
        val bad = HashSet<String>()
        strands.filter { it.closed && it.selfCrossing }.forEach { bad.addAll(it.segments) }
        if (strands.size > 2 && strands.all { it.closed }) strands.forEach { bad.addAll(it.segments) }
        return Errors(badCells, bad)
    }

    /**
     * Every cell has 0, 2 or 4 segments, every arrow is OK (so no arrow cell is a
     * crossing), and the lines form exactly two closed loops that don't cross themselves.
     */
    fun isSolved(cells: List<List<Int>>, e: MasyuEngine.Edges): Boolean {
        val rows = cells.size
        val cols = cells.maxOfOrNull { it.size } ?: 0
        for (r in 0 until rows) for (c in 0 until cols) {
            val d = degree(e, r, c)
            if (d == 1 || d == 3) return false
            if (LRingRules.isArrow(cells[r].getOrNull(c) ?: LRingRules.EMPTY) &&
                LRingRules.arrowState(cells, e, r, c) != LRingRules.ArrowState.OK
            ) return false
        }
        val strands = traceStrands(e, rows, cols)
        return strands.size == 2 && strands.all { it.closed && !it.selfCrossing }
    }
}

/**
 * Double L-Ring (puzzle type 68): L-Ring's question, answer, transport and progress
 * (satisfied arrows / all arrows, arms running straight through crossings), with the
 * two-loop check for completion. Ports frontend/src/progress/doubleLRing.ts and
 * `validateDoubleLRing`.
 */
object DoubleLRingEngine : PuzzleEngine {
    override val puzzleType: Int = 68

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject =
        LRingEngine.extractAnswer(puzzle, userValues)

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> =
        LRingEngine.restoreUserValues(puzzle, answer)

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? {
        return LRingEngine.matchesSolution(puzzle, userValues)
    }

    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double =
        LRingEngine.computeProgress(puzzle, userValues)

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val cells = LRingEngine.parseCells(puzzle)
        return DoubleLRingRules.isSolved(cells, MasyuEngine.edges(cells, userValues))
    }
}
