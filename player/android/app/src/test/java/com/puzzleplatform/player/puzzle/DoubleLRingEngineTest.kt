package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mirrors frontend/src/components/doubleLRingRules.test.ts. */
class DoubleLRingEngineTest {

    private fun puzzle(cells: String): Puzzle = Puzzle(
        id = "dlr",
        puzzleType = 68,
        puzzleTypeName = "double-l-ring",
        puzzleTypeJpLabel = "だぶるえるりんぐ",
        difficulty = 2,
        canonRepr = Json.parseToJsonElement("""{"cells":$cells}""") as JsonObject,
    )

    /** userValues from h/v grids, keyed like the web board. */
    private fun values(h: List<List<Int>>, v: List<List<Int>>): Map<String, Int> = buildMap {
        h.forEachIndexed { r, row -> row.forEachIndexed { c, x -> if (x == 1) put("h:$r,$c", 1) } }
        v.forEachIndexed { r, row -> row.forEachIndexed { c, x -> if (x == 1) put("v:$r,$c", 1) } }
    }

    /** A board and its unique solution (CP-SAT). */
    private class Board(val name: String, val puzzle: Puzzle, val answer: Map<String, Int>)

    private val boards = listOf(
        Board(
            "the rule sheet example",
            puzzle("[[0,0,0,3,0],[0,0,3,0,0],[0,0,0,0,0],[1,0,0,0,0],[0,2,0,0,1]]"),
            values(
                h = listOf(listOf(1, 0, 0, 1), listOf(0, 1, 0, 0), listOf(0, 1, 1, 0), listOf(1, 1, 0, 0), listOf(0, 1, 1, 1)),
                v = listOf(listOf(1, 1, 0, 1, 1), listOf(1, 0, 1, 1, 1), listOf(1, 1, 1, 0, 1), listOf(0, 1, 0, 0, 1)),
            ),
        ),
        Board(
            "puzzle 1",
            puzzle("[[0,0,0,4,0,0,0,3],[0,3,0,0,4,0,0,0],[0,0,4,0,0,0,0,0],[0,0,4,0,0,0,0,3],[2,0,0,0,0,0,0,0],[0,2,0,0,0,0,0,0],[0,0,1,0,2,0,0,0],[0,0,0,1,0,0,0,1]]"),
            values(
                h = listOf(listOf(1, 1, 1, 0, 0, 0, 1), listOf(0, 1, 1, 1, 0, 1, 0), listOf(1, 1, 0, 1, 1, 0, 1), listOf(1, 1, 0, 0, 1, 1, 1), listOf(1, 1, 0, 1, 1, 1, 0), listOf(0, 1, 1, 1, 1, 1, 0), listOf(0, 1, 0, 0, 1, 1, 0), listOf(0, 1, 1, 0, 1, 1, 1)),
                v = listOf(listOf(1, 0, 0, 1, 0, 0, 1, 1), listOf(1, 1, 0, 1, 1, 1, 0, 1), listOf(0, 1, 1, 0, 1, 0, 1, 0), listOf(1, 1, 0, 0, 0, 0, 1, 1), listOf(0, 1, 1, 1, 0, 0, 0, 1), listOf(0, 0, 1, 1, 0, 0, 1, 1), listOf(0, 1, 0, 1, 1, 0, 0, 1)),
            ),
        ),
        Board(
            "puzzle 2",
            puzzle("[[0,0,0,0,0,0,0,0],[0,2,0,0,4,0,0,3],[0,0,0,2,0,0,0,0],[0,0,0,4,0,1,0,0],[0,3,0,4,0,0,0,1],[0,0,1,0,0,0,0,0],[0,0,0,0,0,0,4,0],[0,0,0,0,0,1,0,0]]"),
            values(
                h = listOf(listOf(1, 1, 1, 0, 0, 0, 0), listOf(0, 1, 1, 1, 0, 1, 1), listOf(1, 1, 0, 1, 1, 1, 0), listOf(0, 1, 1, 0, 1, 0, 0), listOf(0, 1, 1, 0, 0, 1, 1), listOf(0, 0, 1, 1, 0, 0, 1), listOf(0, 0, 1, 0, 1, 1, 0), listOf(0, 1, 0, 1, 1, 0, 1)),
                v = listOf(listOf(1, 0, 0, 1, 0, 0, 0, 0), listOf(1, 1, 0, 1, 1, 1, 0, 1), listOf(0, 1, 1, 0, 1, 1, 1, 1), listOf(0, 0, 1, 1, 0, 0, 1, 1), listOf(0, 1, 1, 0, 0, 1, 1, 0), listOf(0, 1, 0, 0, 1, 1, 0, 1), listOf(0, 1, 1, 1, 0, 1, 1, 1)),
            ),
        ),
    )

    /** userValues for closed rectangles given as (top, left, bottom, right) cells. */
    private fun rects(vararg list: List<Int>): Map<String, Int> = buildMap {
        for ((t, l, b, r) in list) {
            for (c in l until r) { put("h:$t,$c", 1); put("h:$b,$c", 1) }
            for (rr in t until b) { put("v:$rr,$l", 1); put("v:$rr,$r", 1) }
        }
    }

    private val blank5 = puzzle("[[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0]]")

    private fun errors(p: Puzzle, v: Map<String, Int>): DoubleLRingRules.Errors {
        val cells = LRingEngine.parseCells(p)
        return DoubleLRingRules.errors(cells, MasyuEngine.edges(cells, v))
    }

    @Test
    fun acceptsEachSolution() {
        for (b in boards) {
            assertTrue(b.name, DoubleLRingEngine.isComplete(b.puzzle, b.answer))
            assertEquals(b.name, 100.0, DoubleLRingEngine.computeProgress(b.puzzle, b.answer), 1e-9)
            val e = errors(b.puzzle, b.answer)
            assertEquals(b.name, emptyList<Pair<Int, Int>>(), e.badCells)
            assertEquals(b.name, emptySet<String>(), e.badSegments)
            // One loop alone is not an L-Ring solution: the boards need the crossings.
            assertFalse(b.name, LRingEngine.isComplete(b.puzzle, b.answer))
        }
    }

    @Test
    fun rejectsASolutionWithASegmentMissing() {
        for (b in boards) {
            val key = b.answer.keys.filter { it.startsWith("h:") }.minOrNull()!!
            assertFalse(b.name, DoubleLRingEngine.isComplete(b.puzzle, b.answer - key))
        }
    }

    @Test
    fun countsLoops() {
        assertTrue(DoubleLRingRules.isSolved(LRingEngine.parseCells(blank5), MasyuEngine.edges(LRingEngine.parseCells(blank5), rects(listOf(0, 0, 2, 2), listOf(1, 1, 3, 3)))))
        assertFalse(DoubleLRingEngine.isComplete(blank5, rects(listOf(0, 0, 2, 2))))
        val three = rects(listOf(0, 0, 1, 1), listOf(0, 3, 1, 4), listOf(3, 0, 4, 1))
        assertFalse(DoubleLRingEngine.isComplete(blank5, three))
        assertEquals(12, errors(blank5, three).badSegments.size)
    }

    @Test
    fun rejectsALoopThatCrossesItself() {
        // A figure-eight through the crossing at (1, 1), plus a separate loop.
        val eight = rects(listOf(3, 3, 4, 4)) + listOf("v:0,1", "v:1,1", "h:1,0", "h:1,1", "h:0,1", "v:0,2", "h:2,0", "v:1,0").associateWith { 1 }
        assertFalse(DoubleLRingEngine.isComplete(blank5, eight))
        assertEquals(8, errors(blank5, eight).badSegments.size)
    }

    @Test
    fun marksACellWithThreeSegments() {
        assertEquals(listOf(1 to 0), errors(blank5, rects(listOf(0, 0, 2, 2)) + ("h:1,0" to 1)).badCells)
    }

    @Test
    fun emptyBoardIsOpen() {
        val p = boards[0].puzzle
        assertFalse(DoubleLRingEngine.isComplete(p, emptyMap()))
        assertEquals(0.0, DoubleLRingEngine.computeProgress(p, emptyMap()), 1e-9)
    }

    @Test
    fun answerRoundTrips() {
        val b = boards[1]
        val json = DoubleLRingEngine.extractAnswer(b.puzzle, b.answer)
        assertEquals(b.answer, DoubleLRingEngine.restoreUserValues(b.puzzle, json))
    }

    @Test
    fun isRegistered() {
        assertEquals(DoubleLRingEngine, PuzzleEngines.forType(68))
    }
}
