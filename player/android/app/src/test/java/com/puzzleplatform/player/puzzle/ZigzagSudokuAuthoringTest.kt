package com.puzzleplatform.player.puzzle

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ZigzagSudokuAuthoringTest {

    private val canon = ZigzagSudokuEngineTest.sampleCanon(1)

    @Test
    fun `every sample round-trips through the board draft with no problems`() {
        for (n in 1..3) {
            val sample = ZigzagSudokuEngineTest.sampleCanon(n)
            val board = BoardDraft.fromCanon(AuthoringType.ZIGZAG_SUDOKU, sample)
            assertEquals(CanonBoard(sample, 9, 9), board.toCanon(AuthoringType.ZIGZAG_SUDOKU))
            assertEquals(emptyList<String>(), board.problems(AuthoringType.ZIGZAG_SUDOKU))
            assertEquals(emptyList<String>(), board.formatProblems(AuthoringType.ZIGZAG_SUDOKU))
        }
    }

    @Test
    fun `the review board locks no cell`() {
        val draft = ZigzagSudokuAuthoring.draftFromCanon(canon)
        assertEquals(40, draft.givens.size)
        val preview = ZigzagSudokuAuthoring.previewPuzzle(draft)
        assertTrue(ZigzagSudokuEngine.parseHints(preview).all { row -> row.all { it == 0 } })
        assertEquals(draft.walls, ZigzagSudokuEngine.parseWalls(preview))
    }

    @Test
    fun `an empty draft starts as plain 3x3 boxes`() {
        val draft = ZigzagSudokuDraft()
        assertEquals(emptyList<String>(), ZigzagSudokuAuthoring.formatProblems(draft))
        assertEquals(listOf("No givens."), ZigzagSudokuAuthoring.problems(draft))
    }

    @Test
    fun `a tap picks the nearest inner edge`() {
        assertEquals(Triple(false, 0, 0), ZigzagSudokuAuthoring.edgeAt(0.95f, 0.5f)) // right of (0,0)
        assertEquals(Triple(true, 3, 4), ZigzagSudokuAuthoring.edgeAt(4.5f, 3.9f)) // under (row 3, col 4)
        assertEquals(Triple(false, 2, 4), ZigzagSudokuAuthoring.edgeAt(5.1f, 2.5f)) // left of (row 2, col 5)
    }

    @Test
    fun `walls toggle freely and bad layouts are format problems`() {
        val draft = ZigzagSudokuAuthoring.draftFromCanon(canon)
        // Remove the wall between the top-left and top-middle rooms: one room of 18.
        val merged = ZigzagSudokuAuthoring.toggleWall(draft, horizontal = false, row = 0, col = 2)
        assertEquals(0, merged.walls.v[0][2])
        val problems = ZigzagSudokuAuthoring.formatProblems(merged)
        assertTrue(problems.any { it.startsWith("A wall doesn't close off a room") })
        assertTrue(problems.any { it.startsWith("The walls must make 9 rooms of 9 cells (now 8 rooms") })
        assertTrue(ZigzagSudokuAuthoring.problems(merged).containsAll(problems))
        // Toggling it back restores the layout.
        assertEquals(draft, ZigzagSudokuAuthoring.toggleWall(merged, horizontal = false, row = 0, col = 2))
        // Off-board edges are ignored.
        assertEquals(draft, ZigzagSudokuAuthoring.toggleWall(draft, horizontal = true, row = 8, col = 0))
    }

    @Test
    fun `repeated givens are a warning`() {
        val draft = ZigzagSudokuAuthoring.draftFromCanon(canon)
        val repeated = ZigzagSudokuAuthoring.setGiven(draft, "0,6", 1)
        assertEquals(listOf("2 givens repeat a digit in a row, column or room (red on the board)."), ZigzagSudokuAuthoring.problems(repeated))
        assertEquals(emptyList<String>(), ZigzagSudokuAuthoring.formatProblems(repeated))
        assertEquals(draft, ZigzagSudokuAuthoring.setGiven(repeated, "0,6", null))
    }
}
