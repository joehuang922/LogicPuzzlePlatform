package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.puzzle.OreDangoEngine.Board
import com.puzzleplatform.player.puzzle.OreDangoEngine.Point
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class OreDangoAuthoringTest {

    // Unit tests run from the app module directory.
    private fun sample(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/ore-dango/$name.canon.json").readText()) as JsonObject

    private fun blank(rows: Int, cols: Int, links: List<List<Int>> = emptyList()) =
        Board(List(rows) { List(cols) { 1 } }, List(rows) { List(cols) { -1 } }, links)

    @Test
    fun samplesRoundTripThroughTheDraft() {
        for ((name, size) in listOf("board-ore-dango-1" to 4, "board-ore-dango-2" to 7, "board-ore-dango-3" to 10, "board-ore-dango-4" to 6)) {
            val canon = sample(name)
            val draft = BoardDraft.fromCanon(AuthoringType.ORE_DANGO, canon)
            assertEquals(name, CanonBoard(canon, size, size), draft.toCanon(AuthoringType.ORE_DANGO))
            assertEquals(name, emptyList<String>(), draft.problems(AuthoringType.ORE_DANGO))
            assertEquals(name, emptyList<String>(), draft.formatProblems(AuthoringType.ORE_DANGO))
        }
    }

    @Test
    fun cyclePointRunsThroughTheNumbersAndDropsLines() {
        var d = OreDangoAuthoring.toggleLink(blank(1, 2), Point(0, 0), Point(0, 1))
        assertEquals(listOf(listOf(0, 0, 0, 1)), d.links)
        for (n in 0..9) {
            d = OreDangoAuthoring.cyclePoint(d, 0, 0)
            assertEquals(n, d.clueAt(0, 0))
        }
        d = OreDangoAuthoring.cyclePoint(d, 0, 0)
        assertEquals(0, d.circles[0][0])
        assertEquals(-1, d.clueAt(0, 0))
        assertTrue(d.links.isEmpty())
        assertEquals(1, OreDangoAuthoring.cyclePoint(d, 0, 0).circles[0][0])
    }

    @Test
    fun toggleLinkKeepsStraightLinesNormalizedAndSorted() {
        var d = blank(3, 3)
        d = OreDangoAuthoring.toggleLink(d, Point(2, 2), Point(0, 0))
        d = OreDangoAuthoring.toggleLink(d, Point(1, 0), Point(0, 1))
        assertEquals(listOf(listOf(0, 0, 2, 2), listOf(0, 1, 1, 0)), d.links)
        assertEquals(d, OreDangoAuthoring.toggleLink(d, Point(0, 0), Point(1, 2)))
        assertEquals(listOf(listOf(0, 1, 1, 0)), OreDangoAuthoring.toggleLink(d, Point(0, 0), Point(2, 2)).links)
    }

    @Test
    fun rowsAndColumnsAtTheEdges() {
        val d = blank(3, 3, listOf(listOf(0, 0, 0, 1), listOf(1, 0, 2, 0)))
        val top = OreDangoAuthoring.addRow(d, top = true)
        assertEquals(4, top.rows)
        assertEquals(listOf(listOf(1, 0, 1, 1), listOf(2, 0, 3, 0)), top.links)
        assertEquals(-1, top.clueAt(0, 0))
        assertEquals(listOf(listOf(0, 1, 0, 2), listOf(1, 1, 2, 1)), OreDangoAuthoring.addCol(d, left = true).links)
        val noTop = OreDangoAuthoring.removeRow(d, 0)
        assertEquals(listOf(listOf(0, 0, 1, 0)), noTop.links)
        assertEquals(d, OreDangoAuthoring.removeRow(blank(2, 2).let { d }, 5))
        assertEquals(listOf(listOf(0, 0, 0, 1)), OreDangoAuthoring.removeRow(d, 2).links)
    }

    @Test
    fun formatProblemsMatchTheWebEditor() {
        fun first(d: Board) = OreDangoAuthoring.formatProblems(d).first()
        assertTrue(first(blank(3, 3, listOf(listOf(0, 0, 1, 2)))).contains("45°"))
        assertTrue(first(blank(3, 3, listOf(listOf(0, 0, 0, 2)))).contains("passes through the circle at R1C2"))
        assertTrue(first(blank(3, 3, listOf(listOf(0, 0, 0, 1), listOf(0, 0, 0, 1)))).contains("drawn twice"))
        assertTrue(first(blank(3, 3, listOf(listOf(0, 0, 0, 5)))).contains("leaves the board"))
        assertTrue(first(blank(3, 3, listOf(listOf(0, 1, 1, 1), listOf(1, 0, 1, 1), listOf(1, 1, 1, 2)))).contains("can't branch"))
        assertTrue(first(blank(3, 3, listOf(listOf(0, 0, 0, 1), listOf(0, 1, 1, 1), listOf(0, 0, 1, 1)))).contains("loop"))
        val two = blank(3, 3, listOf(listOf(0, 0, 0, 1))).copy(clues = listOf(listOf(1, 2, -1), listOf(-1, -1, -1), listOf(-1, -1, -1)))
        assertTrue(first(two).contains("different numbers (1, 2)"))
        val off = blank(3, 3).copy(circles = listOf(listOf(0, 1, 1), listOf(1, 1, 1), listOf(1, 1, 1)), clues = listOf(listOf(2, -1, -1), listOf(-1, -1, -1), listOf(-1, -1, -1)))
        assertEquals(setOf(0 to 0), OreDangoAuthoring.problemCells(off))
        // A line skipping an empty point is fine.
        val gap = blank(3, 3, listOf(listOf(0, 0, 0, 2))).copy(circles = listOf(listOf(1, 0, 1), listOf(1, 1, 1), listOf(1, 1, 1)))
        assertEquals(emptyList<String>(), OreDangoAuthoring.formatProblems(gap))
    }

    @Test
    fun aLineBendsOnAnEmptyPoint() {
        // R1C1 down-right to the empty R2C2, then up to R1C3, under the circle R1C2.
        val start = blank(2, 3).copy(circles = listOf(listOf(1, 1, 1), listOf(1, 0, 1)), clues = listOf(listOf(1, -1, -1), listOf(-1, -1, -1)))
        val half = OreDangoAuthoring.toggleLink(start, Point(0, 0), Point(1, 1))
        assertEquals(listOf("The line to the empty point R2C2 stops there (it must go on to a circle)"), OreDangoAuthoring.formatProblems(half))
        val whole = OreDangoAuthoring.toggleLink(half, Point(1, 1), Point(0, 2))
        assertEquals(listOf(listOf(0, 0, 1, 1), listOf(0, 2, 1, 1)), whole.links)
        assertEquals(emptyList<String>(), OreDangoAuthoring.problems(whole))
        assertEquals(
            listOf(listOf(Point(0, 0), Point(0, 2)), listOf(Point(0, 1)), listOf(Point(1, 0)), listOf(Point(1, 2))),
            OreDangoEngine.skewers(whole),
        )
        assertTrue(OreDangoEngine.isSolved(whole, arrayOf(intArrayOf(1, 0, 0), intArrayOf(0, 0, 0))))
        assertTrue(!OreDangoEngine.isSolved(whole, arrayOf(intArrayOf(1, 0, 1), intArrayOf(0, 0, 0))))
        val three = OreDangoAuthoring.toggleLink(whole, Point(1, 1), Point(1, 2))
        assertTrue(OreDangoAuthoring.formatProblems(three).first().contains("empty point at R2C2 has 3 lines"))
    }

    @Test
    fun warningsAreNoNumbersAndANumberTooBig() {
        assertEquals(listOf("No numbers"), OreDangoAuthoring.problems(blank(2, 2)))
        val big = blank(2, 2, listOf(listOf(0, 0, 0, 1))).copy(clues = listOf(listOf(3, -1), listOf(-1, -1)))
        assertEquals(listOf("Number 3 at R1C1 is more than its skewer's 2 circles"), OreDangoAuthoring.problems(big))
        assertEquals(emptyList<String>(), OreDangoAuthoring.formatProblems(big))
    }
}
