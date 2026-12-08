package com.puzzleplatform.player.puzzle

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class HeyamaruAuthoringTest {

    // Unit tests run from the app module directory.
    private fun sample(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/heyamaru/$name.canon.json").readText()) as JsonObject

    @Test
    fun samplesRoundTripThroughTheDraft() {
        for ((name, size) in listOf("example" to 5, "board-heyamaru-1" to 6, "board-heyamaru-2" to 6)) {
            val canon = sample(name)
            val draft = BoardDraft.fromCanon(AuthoringType.HEYAMARU, canon)
            assertEquals(name, CanonBoard(canon, size, size), draft.toCanon(AuthoringType.HEYAMARU))
            assertEquals(name, emptyList<String>(), draft.problems(AuthoringType.HEYAMARU))
            assertEquals(name, emptyList<String>(), draft.formatProblems(AuthoringType.HEYAMARU))
        }
    }

    @Test
    fun cluesUpToTwiceTheRoom() {
        // One 2x1 room.
        val d = HeyawakeAuthoring.draftFromRooms(2, 1, listOf(HeyawakeEngine.Room(0, 0, 2, 1, null)))
        assertEquals(listOf("No clues"), HeyamaruAuthoring.problems(d))
        assertEquals(emptyList<String>(), HeyamaruAuthoring.formatProblems(d))
        val four = HeyamaruAuthoring.setClue(d, 1, 0, 4)
        assertEquals(emptyList<String>(), HeyamaruAuthoring.problems(four))
        assertEquals(
            listOf("Room at R1C1 has clue 5, more than twice its 2 cells"),
            HeyamaruAuthoring.formatProblems(HeyamaruAuthoring.setClue(d, 1, 0, 5)),
        )
        assertEquals(4, HeyamaruAuthoring.maxClue(2))
    }

    @Test
    fun wallsAndLinesEditAsHeyawake() {
        val d = HeyawakeAuthoring.draftFromRooms(2, 2, listOf(HeyawakeEngine.Room(0, 0, 2, 2, 3)))
        val split = HeyamaruAuthoring.toggleWall(d, 0, 0, WallSide.RIGHT)
        assertTrue(HeyamaruAuthoring.formatProblems(split).any { "wall that doesn't close off" in it })
        val halves = HeyamaruAuthoring.toggleWall(split, 0, 1, WallSide.RIGHT)
        assertEquals(emptyList<String>(), HeyamaruAuthoring.formatProblems(halves))
        assertEquals(2, halves.regions().size)
        assertEquals(3, HeyamaruAuthoring.addRow(d).height)
        assertEquals(3, HeyamaruAuthoring.addCol(d).width)
        assertEquals(1, HeyamaruAuthoring.removeRow(d, 1).height)
        assertEquals(1, HeyamaruAuthoring.removeCol(d, 1).width)
        assertEquals("admin-heyamaru-2x2", HeyamaruAuthoring.previewPuzzle(d).id)
    }
}
