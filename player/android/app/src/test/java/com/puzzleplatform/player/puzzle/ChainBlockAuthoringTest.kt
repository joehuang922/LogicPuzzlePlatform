package com.puzzleplatform.player.puzzle

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class ChainBlockAuthoringTest {

    // Unit tests run from the app module directory.
    private fun sample(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/chain-block/$name.canon.json").readText()) as JsonObject

    private fun draft(vararg rows: List<Int>) = ChainBlockDraft(rows.toList())

    @Test
    fun samplesRoundTripThroughTheDraft() {
        for (name in listOf("board-chain-block-1", "board-chain-block-2", "board-chain-block-3")) {
            val canon = sample(name)
            val board = BoardDraft.fromCanon(AuthoringType.CHAIN_BLOCK, canon)
            assertEquals(name, CanonBoard(canon, 10, 10), board.toCanon(AuthoringType.CHAIN_BLOCK))
            assertEquals(name, emptyList<String>(), board.problems(AuthoringType.CHAIN_BLOCK))
            assertEquals(name, emptyList<String>(), board.formatProblems(AuthoringType.CHAIN_BLOCK))
        }
    }

    @Test
    fun cluesAndQuestionMarks() {
        val d = draft(listOf(0, 0), listOf(0, 0))
        val withQ = ChainBlockAuthoring.setClue(d, 1, 0, ChainBlockAuthoring.QUESTION)
        assertEquals(listOf(listOf(0, -1), listOf(0, 0)), withQ.cells)
        assertEquals(listOf(listOf(0, 5), listOf(0, 0)), ChainBlockAuthoring.setClue(withQ, 1, 0, 5).cells)
        assertEquals(d, ChainBlockAuthoring.setClue(withQ, 1, 0, null))
        assertEquals(d, ChainBlockAuthoring.setClue(withQ, 1, 0, -7))
        assertEquals(-1, ChainBlockAuthoring.parseClue("?"))
        assertEquals(12, ChainBlockAuthoring.parseClue("12"))
        assertEquals(null, ChainBlockAuthoring.parseClue(""))
    }

    @Test
    fun rowsAndColumns() {
        val d = draft(listOf(2, 0), listOf(0, -1))
        val taller = ChainBlockAuthoring.addRow(d, top = true)
        assertEquals(listOf(listOf(0, 0), listOf(2, 0), listOf(0, -1)), taller.cells)
        assertEquals(d, ChainBlockAuthoring.removeRow(taller, 0))
        val wider = ChainBlockAuthoring.addCol(d)
        assertEquals(listOf(listOf(2, 0, 0), listOf(0, -1, 0)), wider.cells)
        assertEquals(d, ChainBlockAuthoring.removeCol(wider, 2))
    }

    @Test
    fun problems() {
        assertEquals(listOf("No clues"), ChainBlockAuthoring.problems(draft(listOf(0, 0), listOf(0, 0))))
        val side = ChainBlockAuthoring.problems(draft(listOf(1, 9), listOf(0, 0)))
        assertTrue(side.toString(), side.any { "side by side" in it } && side.any { "bigger than the board" in it })
        assertEquals(listOf("R1C1: -3 is not a clue"), ChainBlockAuthoring.formatProblems(draft(listOf(-3, 1), listOf(0, 0))))
        // Bad values in a canon become blanks in the draft.
        val canon = JsonObject(mapOf("cells" to JsonArray(listOf(JsonArray(listOf(JsonPrimitive(-3), JsonPrimitive(2)))))))
        assertEquals(listOf(listOf(0, 2)), ChainBlockAuthoring.draftFromCanon(canon).cells)
    }
}
