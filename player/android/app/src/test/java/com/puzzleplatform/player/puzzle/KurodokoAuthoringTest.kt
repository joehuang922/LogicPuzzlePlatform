package com.puzzleplatform.player.puzzle

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class KurodokoAuthoringTest {

    // Unit tests run from the app module directory.
    private fun sample(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/kurodoko/$name.canon.json").readText()) as JsonObject

    private fun draft(vararg rows: List<Int>) = KurodokoDraft(rows.toList())

    @Test
    fun samplesRoundTripThroughTheDraft() {
        for (name in listOf("board-kurodoko-1", "board-kurodoko-3", "board-kurodoko-6")) {
            val canon = sample(name)
            val n = (canon["cells"] as JsonArray).size
            val board = BoardDraft.fromCanon(AuthoringType.KURODOKO, canon)
            assertEquals(name, CanonBoard(canon, n, n), board.toCanon(AuthoringType.KURODOKO))
            assertEquals(name, emptyList<String>(), board.problems(AuthoringType.KURODOKO))
            assertEquals(name, emptyList<String>(), board.formatProblems(AuthoringType.KURODOKO))
        }
    }

    @Test
    fun clues() {
        val d = draft(listOf(0, 0), listOf(0, 0))
        val with12 = KurodokoAuthoring.setClue(d, 1, 0, 12)
        assertEquals(listOf(listOf(0, 12), listOf(0, 0)), with12.cells)
        assertEquals(d, KurodokoAuthoring.setClue(with12, 1, 0, null))
        assertEquals(d, KurodokoAuthoring.setClue(with12, 1, 0, -7))
        assertEquals(d, KurodokoAuthoring.setClue(d, 5, 5, 3))
        assertEquals(12, KurodokoAuthoring.parseClue("12"))
        assertEquals(null, KurodokoAuthoring.parseClue(""))
    }

    @Test
    fun rowsAndColumns() {
        val d = draft(listOf(2, 0), listOf(0, 3))
        val taller = KurodokoAuthoring.addRow(d, top = true)
        assertEquals(listOf(listOf(0, 0), listOf(2, 0), listOf(0, 3)), taller.cells)
        assertEquals(d, KurodokoAuthoring.removeRow(taller, 0))
        val wider = KurodokoAuthoring.addCol(d)
        assertEquals(listOf(listOf(2, 0, 0), listOf(0, 3, 0)), wider.cells)
        assertEquals(d, KurodokoAuthoring.removeCol(wider, 2))
    }

    @Test
    fun problems() {
        assertEquals(listOf("No clues"), KurodokoAuthoring.problems(draft(listOf(0, 0), listOf(0, 0))))
        assertEquals(
            listOf("R1C1: a 1 would be cut off from the other cells", "R2C2: 4 is more than the 3 cells it can see"),
            KurodokoAuthoring.problems(draft(listOf(1, 0), listOf(0, 4))),
        )
        assertEquals(listOf("R1C1: -3 is not a clue"), KurodokoAuthoring.formatProblems(draft(listOf(-3, 2), listOf(0, 0))))
        // Bad values in a canon become blanks in the draft.
        val canon = JsonObject(mapOf("cells" to JsonArray(listOf(JsonArray(listOf(JsonPrimitive(-3), JsonPrimitive(2)))))))
        assertEquals(listOf(listOf(0, 2)), KurodokoAuthoring.draftFromCanon(canon).cells)
    }
}
