package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DiffOneSudokuAuthoringTest {

    @Test
    fun `every sample canon round-trips through the draft with no problems`() {
        for (i in 1..4) {
            val canon = DiffOneSudokuEngineTest.sampleCanon(i)
            val draft = DiffOneSudokuAuthoring.draftFromCanon(canon)
            assertEquals(canon, DiffOneSudokuAuthoring.canonFromDraft(draft))
            val board = BoardDraft.fromCanon(AuthoringType.DIFF_ONE_SUDOKU, canon).toCanon(AuthoringType.DIFF_ONE_SUDOKU)
            assertEquals(CanonBoard(canon, 9, 9), board)
            assertTrue(DiffOneSudokuAuthoring.problems(draft).isEmpty())
            assertTrue(DiffOneSudokuAuthoring.formatProblems(draft).isEmpty())
        }
    }

    @Test
    fun `the review board locks no cell and keeps the double lines`() {
        val draft = DiffOneSudokuAuthoring.draftFromCanon(DiffOneSudokuEngineTest.sampleCanon(1))
        val preview = DiffOneSudokuAuthoring.previewPuzzle(draft)
        assertTrue(DiffOneSudokuEngine.parseHints(preview).all { row -> row.all { it == 0 } })
        assertEquals(1, DiffOneSudokuEngine.parseLines(preview).right[1][1])
    }

    @Test
    fun `an edge toggles its double line`() {
        var draft = DiffOneSudokuDraft()
        val gap = Gap(false, 5, 6)
        draft = DiffOneSudokuAuthoring.toggleLine(draft, gap)
        assertEquals(1, draft.down[5][6])
        draft = DiffOneSudokuAuthoring.toggleLine(draft, gap)
        assertEquals(0, draft.down[5][6])
        assertTrue(draft.right.flatten().all { it == 0 })
    }

    @Test
    fun `a tap near an interior edge hits it, a tap mid-cell or on the frame does not`() {
        assertEquals(Gap(true, 4, 2), DiffOneSudokuAuthoring.edgeAt(2.9f, 4.5f)) // right side of (2,4)
        assertEquals(Gap(true, 4, 2), DiffOneSudokuAuthoring.edgeAt(3.1f, 4.5f)) // left side of (3,4)
        assertEquals(Gap(false, 6, 0), DiffOneSudokuAuthoring.edgeAt(0.5f, 6.85f)) // below (0,6)
        assertNull(DiffOneSudokuAuthoring.edgeAt(4.5f, 4.5f)) // the middle of a cell
        assertNull(DiffOneSudokuAuthoring.edgeAt(0.05f, 4.5f)) // the board's left frame
        assertNull(DiffOneSudokuAuthoring.edgeAt(9.5f, 4.5f)) // off the board
    }

    @Test
    fun `givens that clash are warnings, an empty board is flagged`() {
        assertEquals(listOf("No givens."), DiffOneSudokuAuthoring.problems(DiffOneSudokuDraft()))
        var draft = DiffOneSudokuAuthoring.setGiven(DiffOneSudokuDraft(), "0,0", 3)
        draft = DiffOneSudokuAuthoring.setGiven(draft, "1,0", 4) // consecutive without a line
        draft = DiffOneSudokuAuthoring.setGiven(draft, "2,2", 3) // repeats in the top-left box
        val problems = DiffOneSudokuAuthoring.problems(draft)
        assertEquals(2, problems.size)
        assertTrue(DiffOneSudokuAuthoring.formatProblems(draft).isEmpty())
    }
}
