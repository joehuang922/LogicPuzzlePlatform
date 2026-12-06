package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.puzzle.ChainSudokuEngine.Dir
import com.puzzleplatform.player.puzzle.ChainSudokuEngine.Slot
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ChainSudokuAuthoringTest {

    private val canon = ChainSudokuEngineTest.sampleCanon(1)

    @Test
    fun `every sample round-trips through the board draft with no problems`() {
        for (n in 1..4) {
            val sample = ChainSudokuEngineTest.sampleCanon(n)
            val board = BoardDraft.fromCanon(AuthoringType.CHAIN_SUDOKU, sample)
            assertEquals(CanonBoard(sample, 6, 6), board.toCanon(AuthoringType.CHAIN_SUDOKU))
            assertEquals(emptyList<String>(), board.problems(AuthoringType.CHAIN_SUDOKU))
            assertEquals(emptyList<String>(), board.formatProblems(AuthoringType.CHAIN_SUDOKU))
        }
    }

    @Test
    fun `the review board locks no cell`() {
        val draft = ChainSudokuAuthoring.draftFromCanon(canon)
        assertEquals(12, draft.givens.size)
        val preview = ChainSudokuAuthoring.previewPuzzle(draft)
        assertTrue(ChainSudokuEngine.parseHints(preview).all { row -> row.all { it == 0 } })
        assertEquals(draft.links, ChainSudokuEngine.parseLinks(preview))
    }

    @Test
    fun `an empty draft lists its format problems`() {
        val draft = ChainSudokuDraft()
        assertEquals(listOf("Every cell must be linked into a chain"), ChainSudokuAuthoring.formatProblems(draft))
        assertEquals(36, ChainSudokuAuthoring.looseCells(draft).size)
    }

    @Test
    fun `cycling a link walks none, black, grey, white`() {
        var draft = ChainSudokuAuthoring.draftFromCanon(canon)
        val slot = Slot(Dir.DR, 0, 1)
        assertEquals(0, draft.links.at(slot))
        for (expected in listOf(1, 2, 3, 0)) {
            draft = ChainSudokuAuthoring.cycleLink(draft, slot)
            assertEquals(expected, draft.links.at(slot))
        }
        // Out of range is ignored.
        assertEquals(draft, ChainSudokuAuthoring.cycleLink(draft, Slot(Dir.H, 0, 5)))
    }

    @Test
    fun `a removed link is a format problem with the cells marked`() {
        val draft = ChainSudokuAuthoring.cycleLink(
            ChainSudokuAuthoring.cycleLink(
                ChainSudokuAuthoring.cycleLink(ChainSudokuAuthoring.draftFromCanon(canon), Slot(Dir.H, 1, 1)),
                Slot(Dir.H, 1, 1),
            ),
            Slot(Dir.H, 1, 1),
        ) // black -> grey -> white -> none
        assertEquals(0, draft.links.at(Slot(Dir.H, 1, 1)))
        val problems = ChainSudokuAuthoring.formatProblems(draft)
        assertTrue(problems.any { it.startsWith("Every chain must have 6 cells") })
        assertTrue(ChainSudokuAuthoring.chainSizes(draft).any { row -> row.any { it != 6 } })
    }

    @Test
    fun `two styles at one cell are a format problem`() {
        // (0,0) is black-linked to (1,1); a grey link to (0,1) puts it in two chains.
        val draft = ChainSudokuAuthoring.cycleLink(
            ChainSudokuAuthoring.cycleLink(ChainSudokuAuthoring.draftFromCanon(canon), Slot(Dir.H, 0, 0)),
            Slot(Dir.H, 0, 0),
        )
        assertTrue("0,0" in ChainSudokuAuthoring.mixedCells(draft))
        assertEquals("A cell has links of two different styles", ChainSudokuAuthoring.formatProblems(draft).first())
    }

    @Test
    fun `a tap picks a side gap, the nearer diagonal of a corner, or the cell`() {
        assertNull(ChainSudokuAuthoring.slotAt(0.5f, 0.5f, 6))
        assertEquals(Slot(Dir.H, 0, 0), ChainSudokuAuthoring.slotAt(0.95f, 0.5f, 6))
        assertEquals(Slot(Dir.V, 1, 2), ChainSudokuAuthoring.slotAt(2.5f, 1.9f, 6))
        assertEquals(Slot(Dir.DR, 0, 0), ChainSudokuAuthoring.slotAt(0.95f, 0.95f, 6))
        assertEquals(Slot(Dir.DR, 0, 0), ChainSudokuAuthoring.slotAt(1.05f, 1.05f, 6))
        assertEquals(Slot(Dir.DL, 0, 0), ChainSudokuAuthoring.slotAt(1.05f, 0.95f, 6))
        // The board's outer edge holds no link.
        assertNull(ChainSudokuAuthoring.slotAt(5.95f, 0.5f, 6))
    }

    @Test
    fun `resizing keeps the top-left givens and links`() {
        val draft = ChainSudokuAuthoring.draftFromCanon(canon)
        val small = ChainSudokuAuthoring.resize(draft, 4)
        assertEquals(4, small.size)
        assertTrue(small.givens.keys.all { key -> key.split(",").all { it.toInt() < 4 } })
        assertEquals(draft.links.at(Slot(Dir.DR, 0, 0)), small.links.at(Slot(Dir.DR, 0, 0)))
        assertEquals(3, small.links.grids.getValue(Dir.H).first().size)
        assertEquals(6, ChainSudokuAuthoring.resize(small, 6).size)
    }
}
