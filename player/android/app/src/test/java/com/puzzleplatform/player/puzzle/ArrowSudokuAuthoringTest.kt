package com.puzzleplatform.player.puzzle

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ArrowSudokuAuthoringTest {

    private val canon = ArrowSudokuEngineTest.sampleCanon(1)
    private val draft = ArrowSudokuAuthoring.draftFromCanon(canon)

    @Test
    fun `every sample round-trips through the board draft with no problems`() {
        for (n in 1..3) {
            val sample = ArrowSudokuEngineTest.sampleCanon(n)
            val board = BoardDraft.fromCanon(AuthoringType.ARROW_SUDOKU, sample)
            assertEquals(CanonBoard(sample, 9, 9), board.toCanon(AuthoringType.ARROW_SUDOKU))
            assertEquals(emptyList<String>(), board.problems(AuthoringType.ARROW_SUDOKU))
            assertEquals(emptyList<String>(), board.formatProblems(AuthoringType.ARROW_SUDOKU))
        }
    }

    @Test
    fun `the review board locks no cell and keeps the arrows`() {
        val preview = ArrowSudokuAuthoring.previewPuzzle(draft)
        assertTrue(ArrowSudokuEngine.parseHints(preview).all { row -> row.all { it == 0 } })
        assertEquals(draft.arrows, ArrowSudokuEngine.parseArrows(preview.canonRepr))
    }

    @Test
    fun `a drag steps through cell centres, diagonals included, and undoes`() {
        val start = listOf(4 to 0)
        // From (col 0.5, row 4.5) diagonally to (2.5, 6.5) in one fast move.
        val diagonal = ArrowSudokuAuthoring.dragArrow(start, 0.5f to 4.5f, 2.5f to 6.5f)
        assertEquals(listOf(4 to 0, 5 to 1, 6 to 2), diagonal)
        assertEquals(diagonal + (6 to 3), ArrowSudokuAuthoring.dragArrow(diagonal, 2.5f to 6.5f, 3.5f to 6.5f))
        // Back onto the previous cell undoes the last step.
        assertEquals(diagonal.dropLast(1), ArrowSudokuAuthoring.dragArrow(diagonal, 2.5f to 6.5f, 1.5f to 5.5f))
        // A corner isn't near any centre, and a cell off the board is none.
        assertNull(ArrowSudokuAuthoring.cellAt(1.05f, 1.05f))
        assertNull(ArrowSudokuAuthoring.cellAt(-0.5f, 0.5f))
        // Neither a jump nor a visited cell extends it.
        assertEquals(start, ArrowSudokuAuthoring.extendArrow(start, 4 to 2))
        val loop = listOf(0 to 0, 0 to 1, 1 to 1)
        assertEquals(loop, ArrowSudokuAuthoring.extendArrow(loop, 0 to 0))
    }

    @Test
    fun `arrows are added and deleted by a tap`() {
        val drawn = ArrowSudokuAuthoring.addArrow(draft, listOf(0 to 0, 0 to 1))
        assertEquals(draft.arrows.size + 1, drawn.arrows.size)
        assertEquals(draft, ArrowSudokuAuthoring.removeArrowAt(drawn, col = 1, row = 0))
        assertEquals(draft, ArrowSudokuAuthoring.addArrow(draft, listOf(0 to 0)))
        assertEquals(draft, ArrowSudokuAuthoring.removeArrowAt(draft, col = 0, row = 0))
    }

    @Test
    fun `arrows the canon can't hold are format problems, with their cells`() {
        fun problems(vararg arrows: List<Pair<Int, Int>>) =
            ArrowSudokuAuthoring.formatProblemCells(ArrowSudokuDraft(arrows = arrows.toList()))
        assertEquals(
            listOf("An arrow needs a circle and at least one more cell" to setOf("3,0")),
            problems(listOf(0 to 3)),
        )
        assertEquals(listOf("An arrow leaves the board" to setOf("9,0")), problems(listOf(0 to 8, 0 to 9)))
        assertEquals(
            listOf("An arrow jumps between cells that aren't neighbours" to setOf("0,0", "2,0")),
            problems(listOf(0 to 0, 0 to 2)),
        )
        assertEquals(
            listOf("A cell is used twice by arrows" to setOf("1,1")),
            problems(listOf(0 to 0, 1 to 1), listOf(2 to 2, 1 to 1)),
        )
        // Two arrows crossing between cells share none.
        assertEquals(emptyList<Any>(), problems(listOf(0 to 0, 1 to 1), listOf(0 to 1, 1 to 0)))
    }

    @Test
    fun `misreads are warnings, not format problems`() {
        assertEquals(listOf("No arrows", "No givens"), ArrowSudokuAuthoring.problems(ArrowSudokuDraft()))
        val repeated = ArrowSudokuAuthoring.setGiven(draft, "0,0", 9)
        assertEquals(listOf("Givens repeat in a row, column or box"), ArrowSudokuAuthoring.problems(repeated))
        // Four cells of one row after the circle: 1 + 2 + 3 + 4 = 10.
        val long = listOf(1 to 0, 0 to 1, 0 to 2, 0 to 3, 0 to 4)
        assertEquals(10, ArrowSudokuAuthoring.leastArrowSum(long))
        assertTrue(
            "An arrow's digits can't add up to 9 or less" in
                ArrowSudokuAuthoring.warnings(ArrowSudokuAuthoring.addArrow(draft, long)),
        )
        // The arrow at R8C5 with a 1 in its circle: its two cells need 2 or more.
        val broken = draft.copy(givens = mapOf("4,7" to 1))
        assertEquals(listOf("Givens break an arrow's sum"), ArrowSudokuAuthoring.warnings(broken))
        assertEquals(emptyList<String>(), ArrowSudokuAuthoring.formatProblems(broken))
    }
}
