package com.puzzleplatform.player.puzzle

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class DumbbellAuthoringTest {

    // Unit tests run from the app module directory.
    private fun sample(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/dumbbell/$name.canon.json").readText()) as JsonObject

    private val example = DumbbellAuthoring.draftFromCanon(sample("board-dumbbell-example"))

    @Test
    fun samplesRoundTripThroughTheDraft() {
        for ((name, size) in listOf("example" to 5, "1" to 8, "2" to 8, "3" to 10, "4" to 10)) {
            val canon = sample("board-dumbbell-$name")
            val board = BoardDraft.fromCanon(AuthoringType.DUMBBELL, canon)
            assertEquals(name, CanonBoard(canon, size, size), board.toCanon(AuthoringType.DUMBBELL))
            assertEquals(name, emptyList<String>(), board.problems(AuthoringType.DUMBBELL))
            assertEquals(name, emptyList<String>(), board.formatProblems(AuthoringType.DUMBBELL))
        }
    }

    @Test
    fun editsAreCountryRoads() {
        val numbered = DumbbellAuthoring.setNumber(example, 2, 2, 4)
        assertEquals(4, numbered.number(2, 2))
        assertEquals(example, DumbbellAuthoring.setNumber(numbered, 2, 2, null))
        val walled = DumbbellAuthoring.toggleWall(example, "h:2,2")
        assertEquals(example, DumbbellAuthoring.toggleWall(walled, "h:2,2"))
        assertEquals(6, DumbbellAuthoring.addRow(example, top = true).rows)
        assertEquals("admin-dumbbell-draft-5x5", DumbbellAuthoring.previewPuzzle(example).id)
    }

    @Test
    fun problemsAndWarnings() {
        // A wall inside the middle room dead-ends: a format problem.
        val dangling = DumbbellAuthoring.toggleWall(example, "h:2,2")
        assertEquals(listOf("Wall at R3C3 doesn't close off a room"), DumbbellAuthoring.formatProblems(dangling))
        // Two numbers in one room.
        val two = DumbbellAuthoring.setNumber(example, 0, 1, 3)
        assertEquals(listOf("Two numbers in one room (R1C1 and R1C2)"), DumbbellAuthoring.problems(two))
        // A number under 3.
        val small = DumbbellAuthoring.setNumber(example, 0, 0, 2)
        assertEquals(listOf("Number 2 at R1C1 is under 3 (a dumbbell covers 3+ cells)"), DumbbellAuthoring.problems(small))
    }
}
