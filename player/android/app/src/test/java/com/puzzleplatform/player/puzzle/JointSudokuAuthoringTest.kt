package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class JointSudokuAuthoringTest {

    @Test
    fun `every sample canon round-trips through the draft with no problems`() {
        for (i in 1..2) {
            val canon = JointSudokuEngineTest.sampleCanon(i)
            val draft = JointSudokuAuthoring.draftFromCanon(canon)
            assertEquals(7, draft.size)
            assertEquals(canon, JointSudokuAuthoring.canonFromDraft(draft))
            val board = BoardDraft.fromCanon(AuthoringType.JOINT_SUDOKU, canon).toCanon(AuthoringType.JOINT_SUDOKU)
            assertEquals(CanonBoard(canon, 7, 7), board)
            assertTrue(JointSudokuAuthoring.problems(draft).isEmpty())
            assertTrue(JointSudokuAuthoring.formatProblems(draft).isEmpty())
        }
    }

    @Test
    fun `the review board locks no cell and keeps the joints`() {
        val draft = JointSudokuAuthoring.draftFromCanon(JointSudokuEngineTest.sampleCanon(1))
        val preview = JointSudokuAuthoring.previewPuzzle(draft)
        assertTrue(JointSudokuEngine.parseHints(preview).all { row -> row.all { it == 0 } })
        assertEquals(1, JointSudokuEngine.parseJoints(preview).right[1][0])
    }

    @Test
    fun `a gap toggles its joint`() {
        var draft = JointSudokuDraft()
        val gap = Gap(false, 5, 6)
        draft = JointSudokuAuthoring.toggleJoint(draft, gap)
        assertEquals(1, draft.down[5][6])
        draft = JointSudokuAuthoring.toggleJoint(draft, gap)
        assertEquals(0, draft.down[5][6])
        assertTrue(draft.right.flatten().all { it == 0 })
    }

    @Test
    fun `resizing keeps the top-left and drops what no longer fits`() {
        var draft = JointSudokuDraft(size = 7)
        draft = JointSudokuAuthoring.setGiven(draft, "0,0", 7)
        draft = JointSudokuAuthoring.setGiven(draft, "6,6", 1)
        draft = JointSudokuAuthoring.setGiven(draft, "1,1", 5)
        draft = JointSudokuAuthoring.toggleJoint(draft, Gap(true, 0, 0))
        val small = JointSudokuAuthoring.resize(draft, 6)
        assertEquals(6, small.size)
        assertEquals(mapOf("1,1" to 5), small.givens) // 7 is above 6; (6,6) is off the board
        assertEquals(1, small.right[0][0])
        assertEquals(5, small.right[0].size)
        assertEquals(5, small.down.size)
        assertEquals(small, JointSudokuAuthoring.resize(small, 3)) // below 4: unchanged
        val big = JointSudokuAuthoring.resize(small, 7)
        assertEquals(7, big.size)
        assertEquals(6, big.right[0].size)
    }

    @Test
    fun `givens that clash are warnings, an empty board is flagged`() {
        assertEquals(listOf("No givens."), JointSudokuAuthoring.problems(JointSudokuDraft()))
        var draft = JointSudokuAuthoring.setGiven(JointSudokuDraft(), "0,0", 3)
        draft = JointSudokuAuthoring.setGiven(draft, "1,0", 4) // consecutive with no joint
        draft = JointSudokuAuthoring.setGiven(draft, "0,3", 3) // repeats in column 0
        val problems = JointSudokuAuthoring.problems(draft)
        assertEquals(2, problems.size)
        assertTrue(JointSudokuAuthoring.formatProblems(draft).isEmpty())
    }
}
