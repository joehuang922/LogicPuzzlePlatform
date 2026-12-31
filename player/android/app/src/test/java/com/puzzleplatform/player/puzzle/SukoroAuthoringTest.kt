package com.puzzleplatform.player.puzzle

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class SukoroAuthoringTest {

    // Unit tests run from the app module directory.
    private fun sample(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/sukoro/$name.canon.json").readText()) as JsonObject

    private fun draft(vararg rows: List<Int>) = SukoroDraft(rows.toList())

    @Test
    fun samplesRoundTripThroughTheDraft() {
        for (name in listOf("board-sukoro-1", "board-sukoro-2", "board-sukoro-3")) {
            val canon = sample(name)
            val n = (canon["cells"] as JsonArray).size
            val board = BoardDraft.fromCanon(AuthoringType.SUKORO, canon)
            assertEquals(name, CanonBoard(canon, n, n), board.toCanon(AuthoringType.SUKORO))
            assertEquals(name, emptyList<String>(), board.problems(AuthoringType.SUKORO))
            assertEquals(name, emptyList<String>(), board.formatProblems(AuthoringType.SUKORO))
        }
    }

    @Test
    fun givens() {
        val d = draft(listOf(0, 0), listOf(0, 0))
        val with4 = SukoroAuthoring.setGiven(d, 1, 0, 4)
        assertEquals(listOf(listOf(0, 4), listOf(0, 0)), with4.cells)
        for (none in listOf(null, 0, 5, -1)) assertEquals(d, SukoroAuthoring.setGiven(with4, 1, 0, none))
        assertEquals(d, SukoroAuthoring.setGiven(d, 5, 5, 3))
    }

    @Test
    fun rowsAndColumns() {
        val d = draft(listOf(2, 0), listOf(0, 3))
        val taller = SukoroAuthoring.addRow(d, top = true)
        assertEquals(listOf(listOf(0, 0), listOf(2, 0), listOf(0, 3)), taller.cells)
        assertEquals(d, SukoroAuthoring.removeRow(taller, 0))
        val wider = SukoroAuthoring.addCol(d)
        assertEquals(listOf(listOf(2, 0, 0), listOf(0, 3, 0)), wider.cells)
        assertEquals(d, SukoroAuthoring.removeCol(wider, 2))
    }

    @Test
    fun problems() {
        assertEquals(listOf("No givens"), SukoroAuthoring.problems(draft(listOf(0, 0), listOf(0, 0))))
        assertEquals(
            listOf("R1C1: 3 is more than its 2 neighbours", "R2C2: next to another 1", "R2C3: next to another 1"),
            SukoroAuthoring.problems(draft(listOf(3, 0, 0), listOf(0, 1, 1))),
        )
        assertEquals(listOf("R1C1: 5 is not a number from 1 to 4"), SukoroAuthoring.formatProblems(draft(listOf(5, 2), listOf(0, 0))))
        // Bad values in a canon become blanks in the draft.
        val canon = JsonObject(mapOf("cells" to JsonArray(listOf(JsonArray(listOf(JsonPrimitive(7), JsonPrimitive(2)))))))
        assertEquals(listOf(listOf(0, 2)), SukoroAuthoring.draftFromCanon(canon).cells)
    }
}
