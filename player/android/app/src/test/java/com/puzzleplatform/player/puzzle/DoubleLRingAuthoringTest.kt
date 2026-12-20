package com.puzzleplatform.player.puzzle

import java.io.File
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Test

class DoubleLRingAuthoringTest {

    private fun sample(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/double-l-ring/$name.canon.json").readText()) as JsonObject

    @Test
    fun samplesRoundTripThroughBoardDraftWithNoProblems() {
        for (name in listOf("double-l-ring-board-1", "double-l-ring-board-2")) {
            val canon = sample(name)
            val board = BoardDraft.fromCanon(AuthoringType.DOUBLE_L_RING, canon)
            assertEquals(name, BoardDraft(doubleLRing = board.doubleLRing), board)
            assertEquals(name, CanonBoard(canon, 8, 8), board.toCanon(AuthoringType.DOUBLE_L_RING))
            assertEquals(name, emptyList<String>(), board.problems(AuthoringType.DOUBLE_L_RING))
            assertEquals(name, emptyList<String>(), board.formatProblems(AuthoringType.DOUBLE_L_RING))
        }
    }

    @Test
    fun previewPuzzleIsTypeSixtyEight() {
        val d = DoubleLRingAuthoring.draftFromCanon(sample("double-l-ring-board-1"))
        val p = DoubleLRingAuthoring.previewPuzzle(d)
        assertEquals(68, p.puzzleType)
        assertEquals("double-l-ring", p.puzzleTypeName)
    }

    @Test
    fun editsAndWarnings() {
        var d = DoubleLRingAuthoring.draftFromCanon(sample("double-l-ring-board-1"))
        // R1C1 is empty; make it an up arrow, off the board.
        d = DoubleLRingAuthoring.setCell(d, col = 0, row = 0, value = 1)
        assertEquals(listOf("R1C1: the up arrow points off the board"), DoubleLRingAuthoring.problems(d))
        d = DoubleLRingAuthoring.addRow(DoubleLRingAuthoring.addCol(d))
        assertEquals(9 to 9, d.rows to d.cols)
        d = DoubleLRingAuthoring.removeRow(DoubleLRingAuthoring.removeCol(d, 8), 8)
        assertEquals(8 to 8, d.rows to d.cols)
        assertEquals(1, DoubleLRingAuthoring.problems(ClueGridDraft(List(3) { List(3) { 0 } })).size)
    }
}
