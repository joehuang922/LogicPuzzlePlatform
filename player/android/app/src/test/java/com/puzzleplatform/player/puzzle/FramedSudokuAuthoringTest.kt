package com.puzzleplatform.player.puzzle

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FramedSudokuAuthoringTest {

    private val canon = FramedSudokuEngineTest.sampleCanon(1)
    private val draft = FramedSudokuAuthoring.draftFromCanon(canon)

    @Test
    fun `every sample round-trips through the board draft with no problems`() {
        for (n in 1..7) {
            val sample = FramedSudokuEngineTest.sampleCanon(n)
            val board = BoardDraft.fromCanon(AuthoringType.FRAMED_SUDOKU, sample)
            assertEquals(CanonBoard(sample, 9, 9), board.toCanon(AuthoringType.FRAMED_SUDOKU))
            assertEquals(emptyList<String>(), board.problems(AuthoringType.FRAMED_SUDOKU))
            assertEquals(emptyList<String>(), board.formatProblems(AuthoringType.FRAMED_SUDOKU))
        }
    }

    @Test
    fun `the review board locks no cell and keeps the cages`() {
        val preview = FramedSudokuAuthoring.previewPuzzle(draft)
        assertTrue(FramedSudokuEngine.parseHints(preview).all { row -> row.all { it == 0 } })
        assertEquals(FramedSudokuEngine.cages(canon), FramedSudokuEngine.cages(preview.canonRepr))
    }

    @Test
    fun `an empty draft is one sumless cage per cell`() {
        val empty = FramedSudokuDraft()
        assertEquals(81, FramedSudokuAuthoring.frames(empty).cages.size)
        assertEquals(listOf("A cage has no sum."), FramedSudokuAuthoring.problems(empty))
    }

    @Test
    fun `a tap near a line picks its wall, a tap mid-cell picks the cell`() {
        assertEquals(Triple(false, 0, 0), FramedSudokuAuthoring.edgeAt(0.95f, 0.5f)) // right of (0,0)
        assertEquals(Triple(true, 3, 4), FramedSudokuAuthoring.edgeAt(4.5f, 3.9f)) // under (row 3, col 4)
        assertNull(FramedSudokuAuthoring.edgeAt(4.5f, 3.5f))
        assertNull(FramedSudokuAuthoring.edgeAt(0.05f, 0.5f)) // the outer border
    }

    @Test
    fun `sums are typed digit by digit and cleared`() {
        val cleared = FramedSudokuAuthoring.clearSum(draft, "0,0")
        val one = FramedSudokuAuthoring.typeSumDigit(cleared, "0,0", 1)
        assertEquals(1, one.sums["0,0"])
        assertEquals(draft, FramedSudokuAuthoring.typeSumDigit(one, "0,0", 2))
        // At most three digits.
        val long = (1..4).fold(cleared) { d, _ -> FramedSudokuAuthoring.typeSumDigit(d, "0,0", 1) }
        assertEquals(111, long.sums["0,0"])
    }

    @Test
    fun `cages without exactly one sum on their head are format problems`() {
        // The 12 moved off the head of its cage (row 0, cols 0-1).
        val moved = FramedSudokuAuthoring.typeSumDigit(
            FramedSudokuAuthoring.typeSumDigit(FramedSudokuAuthoring.clearSum(draft, "0,0"), "1,0", 1), "1,0", 2,
        )
        assertEquals(
            listOf("A cage's sum must sit on its first cell (top row, leftmost)."),
            FramedSudokuAuthoring.formatProblems(moved),
        )
        val none = FramedSudokuAuthoring.clearSum(draft, "0,0")
        assertEquals(listOf("A cage has no sum."), FramedSudokuAuthoring.formatProblems(none))
        // Opening the wall right of (row 0, col 1) joins the 12-cage to the 11-cage.
        val joined = FramedSudokuAuthoring.toggleWall(draft, horizontal = false, row = 0, col = 1)
        assertTrue("A cage has more than one sum." in FramedSudokuAuthoring.formatProblems(joined))
        assertEquals(draft, FramedSudokuAuthoring.toggleWall(joined, horizontal = false, row = 0, col = 1))
        // A wall inside a cage closes nothing off: one open 81-cell cage, one wall added.
        val open = FramedSudokuDraft(
            sums = mapOf("0,0" to 405),
            walls = ZigzagSudokuEngine.Walls(h = List(8) { List(9) { 0 } }, v = List(9) { List(8) { 0 } }),
        )
        assertEquals(emptyList<String>(), FramedSudokuAuthoring.formatProblems(open))
        val dangling = FramedSudokuAuthoring.toggleWall(open, horizontal = true, row = 4, col = 4)
        assertEquals(
            listOf("A cage wall doesn't close off a cage (same cage on both sides)."),
            FramedSudokuAuthoring.formatProblems(dangling),
        )
    }

    @Test
    fun `misreads are warnings, not format problems`() {
        val off = FramedSudokuAuthoring.typeSumDigit(FramedSudokuAuthoring.clearSum(draft, "0,0"), "0,0", 1)
        assertEquals(emptyList<String>(), FramedSudokuAuthoring.formatProblems(off))
        assertTrue("The sums add up to 394, not 405 (check each sum)." in FramedSudokuAuthoring.warnings(off))
        // The given 8 leaves 1 for its neighbour: a sum of 8 is already broken.
        val broken = FramedSudokuAuthoring.typeSumDigit(FramedSudokuAuthoring.clearSum(draft, "0,0"), "0,0", 8)
        assertTrue("Givens break their cage's sum (red sum)." in FramedSudokuAuthoring.warnings(broken))
        val repeated = FramedSudokuAuthoring.setGiven(draft, "1,0", 8)
        // An 8 beside the given 8 repeats in row 1 and column 2 (which has an 8 too), and
        // overshoots the 12.
        assertEquals(
            listOf(
                "3 givens repeat a digit in a row, column or box (red on the board).",
                "Givens break their cage's sum (red sum).",
            ),
            FramedSudokuAuthoring.warnings(repeated),
        )
    }
}
