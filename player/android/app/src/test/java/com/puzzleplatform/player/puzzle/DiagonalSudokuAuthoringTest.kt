package com.puzzleplatform.player.puzzle

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class DiagonalSudokuAuthoringTest {

    private val canon = DiagonalSudokuEngineTest.sampleCanon(1)

    @Test
    fun `every sample round-trips through the board draft with no problems`() {
        for (n in 1..3) {
            val sample = DiagonalSudokuEngineTest.sampleCanon(n)
            val board = BoardDraft.fromCanon(AuthoringType.DIAGONAL_SUDOKU, sample)
            assertEquals(CanonBoard(sample, 9, 9), board.toCanon(AuthoringType.DIAGONAL_SUDOKU))
            assertEquals(emptyList<String>(), board.problems(AuthoringType.DIAGONAL_SUDOKU))
            assertEquals(emptyList<String>(), board.formatProblems(AuthoringType.DIAGONAL_SUDOKU))
        }
    }

    @Test
    fun `the review board locks no cell`() {
        val draft = DiagonalSudokuAuthoring.draftFromCanon(canon)
        assertEquals(32, draft.givens.size)
        val preview = DiagonalSudokuAuthoring.previewPuzzle(draft)
        assertTrue(DiagonalSudokuEngine.parseHints(preview).all { row -> row.all { it == 0 } })
    }

    @Test
    fun `an empty draft only warns`() {
        val draft = DiagonalSudokuDraft()
        assertEquals(emptyList<String>(), DiagonalSudokuAuthoring.formatProblems(draft))
        assertEquals(listOf("No givens."), DiagonalSudokuAuthoring.problems(draft))
    }

    @Test
    fun `givens repeated on a diagonal are a warning`() {
        val draft = DiagonalSudokuAuthoring.draftFromCanon(canon)
        val repeated = DiagonalSudokuAuthoring.setGiven(DiagonalSudokuAuthoring.setGiven(draft, "0,0", 3), "8,8", 3)
        assertEquals(setOf("0,0", "8,8"), DiagonalSudokuAuthoring.repeatedGivens(repeated))
        assertEquals(
            listOf("2 givens repeat a digit in a row, column, box or diagonal (red on the board)."),
            DiagonalSudokuAuthoring.problems(repeated),
        )
        assertEquals(emptyList<String>(), DiagonalSudokuAuthoring.formatProblems(repeated))
        // Clearing and out-of-range digits.
        assertEquals(draft, DiagonalSudokuAuthoring.setGiven(DiagonalSudokuAuthoring.setGiven(repeated, "0,0", null), "8,8", null))
        assertEquals(draft, DiagonalSudokuAuthoring.setGiven(draft, "0,0", 0))
    }
}
