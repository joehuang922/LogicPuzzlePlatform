package com.puzzleplatform.player.puzzle

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.File

class BalloonBoxAuthoringTest {

    // Unit tests run from the app module directory.
    private fun sample(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/balloon-box/$name.canon.json").readText()) as JsonObject

    private val example = BalloonBoxAuthoring.draftFromCanon(sample("balloon-box-example"))

    @Test
    fun samplesRoundTripThroughTheDraft() {
        for ((name, size) in listOf("balloon-box-example" to 5, "balloon-box-board-1" to 8, "balloon-box-board-2" to 10,
            "balloon-box-board-3" to 10, "balloon-box-board-4" to 10)) {
            val canon = sample(name)
            val board = BoardDraft.fromCanon(AuthoringType.BALLOON_BOX, canon)
            assertEquals(name, CanonBoard(canon, size, size), board.toCanon(AuthoringType.BALLOON_BOX))
            assertEquals(name, emptyList<String>(), board.problems(AuthoringType.BALLOON_BOX))
        }
    }

    @Test
    fun edits() {
        var d = BalloonBoxAuthoring.toggleGrey(example, 0, 0)
        assertEquals(BalloonBoxEngine.GREY, d.value(0, 0))
        assertEquals(example, BalloonBoxAuthoring.toggleGrey(d, 0, 0))
        // A number turns a grey cell white; toggling a numbered cell makes it grey.
        d = BalloonBoxAuthoring.setNumber(example, 0, 3, 2)
        assertEquals(2, d.value(0, 3))
        assertEquals(BalloonBoxEngine.GREY, BalloonBoxAuthoring.toggleGrey(d, 0, 3).value(0, 3))
        assertEquals(0, BalloonBoxAuthoring.setNumber(d, 0, 3, null).value(0, 3))
        assertEquals(5, BalloonBoxAuthoring.parseNumber("5"))
        assertNull(BalloonBoxAuthoring.parseNumber("0"))
        assertNull(BalloonBoxAuthoring.parseNumber(""))
    }

    @Test
    fun rowsAndColumns() {
        val wider = BalloonBoxAuthoring.addCol(example)
        assertEquals(6, wider.cols)
        assertEquals(0, wider.value(0, 5))
        assertEquals(example, BalloonBoxAuthoring.removeEdgeCol(wider, left = false))
        val taller = BalloonBoxAuthoring.addRow(example, top = true)
        assertEquals(example, BalloonBoxAuthoring.removeEdgeRow(taller, top = true))
    }

    @Test
    fun formatProblemsAndWarnings() {
        assertEquals(emptyList<String>(), BalloonBoxAuthoring.problems(example))
        val ragged = BalloonBoxEngine.Board(listOf(listOf(0, 0), listOf(0)))
        assertEquals(listOf("The rows are not all the same length"), BalloonBoxAuthoring.formatProblems(ragged))
        val off = BalloonBoxAuthoring.setNumber(example, 0, 0, 2)
        assertEquals(emptyList<String>(), BalloonBoxAuthoring.formatProblems(off))
        assertEquals(listOf("The numbers add up to 12, but there are 10 grey cells"), BalloonBoxAuthoring.problems(off))
        val big = BalloonBoxAuthoring.setNumber(BalloonBoxAuthoring.setNumber(example, 3, 4, 0), 4, 4, 9)
        assertEquals(
            listOf("The numbers add up to 15, but there are 10 grey cells", "The 9 is bigger than the largest grey area (5)"),
            BalloonBoxAuthoring.problems(big),
        )
    }

    @Test
    fun typeIsListed() {
        assertEquals(AuthoringType.BALLOON_BOX, AuthoringType.forPuzzleType(70))
        assertEquals(true, AuthoringType.BALLOON_BOX.incubating)
    }
}
