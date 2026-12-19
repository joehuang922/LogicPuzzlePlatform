package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class CalcSudokuAuthoringTest {

    @Test
    fun `every sample canon round-trips through the draft with no problems`() {
        for (i in 1..2) {
            val canon = CalcSudokuEngineTest.sampleCanon(i)
            val draft = CalcSudokuAuthoring.draftFromCanon(canon)
            assertEquals(9, draft.size)
            assertEquals(canon, CalcSudokuAuthoring.canonFromDraft(draft))
            val board = BoardDraft.fromCanon(AuthoringType.CALC_SUDOKU, canon).toCanon(AuthoringType.CALC_SUDOKU)
            assertEquals(CanonBoard(canon, 9, 9), board)
            assertTrue(CalcSudokuAuthoring.problems(draft).isEmpty())
            assertTrue(CalcSudokuAuthoring.formatProblems(draft).isEmpty())
        }
    }

    @Test
    fun `the review board locks no cell and keeps the clues`() {
        val draft = CalcSudokuAuthoring.draftFromCanon(CalcSudokuEngineTest.sampleCanon(1))
        val preview = CalcSudokuAuthoring.previewPuzzle(draft)
        assertTrue(CalcSudokuEngine.parseHints(preview).all { row -> row.all { it == 0 } })
        assertEquals(16, CalcSudokuEngine.parseNumbers(preview).right[0][7])
        assertEquals(2, CalcSudokuEngine.parseSigns(preview).right[0][2])
    }

    @Test
    fun `a gap holds a sign or a number, never both`() {
        val gap = Gap(true, 2, 3)
        var draft = CalcSudokuAuthoring.setNumber(CalcSudokuDraft(), gap, 12)
        assertEquals(12, CalcSudokuAuthoring.numberAt(draft, gap))
        draft = CalcSudokuAuthoring.cycleSign(draft, gap)
        assertEquals(1, draft.right[2][3])
        assertEquals(0, draft.rightNum[2][3])
        draft = CalcSudokuAuthoring.setNumber(draft, gap, -4)
        assertEquals(0, draft.right[2][3])
        assertEquals(-4, draft.rightNum[2][3])
        val down = Gap(false, 0, 0)
        draft = CalcSudokuAuthoring.cycleSign(CalcSudokuAuthoring.cycleSign(draft, down), down)
        assertEquals(2, draft.down[0][0])
        assertEquals(0, CalcSudokuAuthoring.cycleSign(draft, down).down[0][0])
    }

    @Test
    fun `numbers out of range and doubled gaps are format problems`() {
        var draft = CalcSudokuAuthoring.setNumber(CalcSudokuDraft(), Gap(true, 0, 0), 18) // 9 + 9 needs a repeat
        draft = CalcSudokuAuthoring.setNumber(draft, Gap(false, 0, 0), -9)
        draft = CalcSudokuAuthoring.setNumber(draft, Gap(true, 1, 1), 17)
        draft = CalcSudokuAuthoring.setNumber(draft, Gap(false, 1, 1), -8)
        assertEquals(2, CalcSudokuAuthoring.formatProblems(draft).size)
        assertEquals(setOf(Gap(true, 0, 0), Gap(false, 0, 0)), CalcSudokuAuthoring.problemGaps(draft))
        // A canon can arrive with both clues in one gap.
        val both = draft.copy(right = draft.right.mapIndexed { r, row -> row.mapIndexed { c, v -> if (r == 1 && c == 1) 1 else v } })
        assertTrue(CalcSudokuAuthoring.formatProblems(both).any { "both" in it })
    }

    @Test
    fun `givens that clash are warnings, an empty board is flagged`() {
        assertEquals(listOf("No signs or numbers between cells."), CalcSudokuAuthoring.problems(CalcSudokuDraft()))
        var draft = CalcSudokuAuthoring.setNumber(CalcSudokuDraft(), Gap(true, 0, 0), 10)
        draft = CalcSudokuAuthoring.setGiven(draft, "0,0", 3)
        draft = CalcSudokuAuthoring.setGiven(draft, "1,0", 4) // 3 + 4 is not 10
        draft = CalcSudokuAuthoring.setGiven(draft, "0,3", 3) // repeats in column 0
        assertEquals(2, CalcSudokuAuthoring.problems(draft).size)
        assertTrue(CalcSudokuAuthoring.formatProblems(draft).isEmpty())
    }

    @Test
    fun `the box chips keep the clues`() {
        val draft = CalcSudokuAuthoring.setNumber(CalcSudokuDraft(), Gap(true, 0, 0), 10)
        val boxless = CalcSudokuAuthoring.setBoxes(draft, SudokuEngine.Dims.boxless(9))
        assertEquals(10, boxless.rightNum[0][0])
        assertTrue(CalcSudokuAuthoring.boxOptions(9).contains(SudokuEngine.Dims.boxless(9)))
    }
}
