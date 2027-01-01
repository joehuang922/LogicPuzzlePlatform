package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.puzzle.MiddleLoopEngine.Board
import com.puzzleplatform.player.puzzle.MiddleLoopEngine.Dot
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class MiddleLoopAuthoringTest {

    private val type = AuthoringType.MIDDLE_LOOP

    @Test
    fun samplesRoundTripThroughTheDraft() {
        for (i in 1..3) {
            val name = "board-middle-loop-$i"
            // Unit tests run from the app module directory.
            val canon = Json.parseToJsonElement(File("../../../docs/middle-loop/$name.canon.json").readText()) as JsonObject
            val board = BoardDraft.fromCanon(type, canon)
            assertEquals(name, CanonBoard(canon, 10, 10), board.toCanon(type))
            assertEquals(name, emptyList<String>(), board.problems(type))
            assertEquals(name, emptyList<String>(), board.formatProblems(type))
        }
    }

    @Test
    fun toggleDotAddsInOrderAndRemoves() {
        val draft = listOf(Dot(5, 2), Dot(1, 4), Dot(3, 3)).fold(Board(3, 3), MiddleLoopAuthoring::toggleDot)
        assertEquals(listOf(Dot(1, 4), Dot(3, 3), Dot(5, 2)), draft.dots)
        assertEquals(listOf(Dot(1, 4), Dot(5, 2)), MiddleLoopAuthoring.toggleDot(draft, Dot(3, 3)).dots)
        assertEquals(draft, MiddleLoopAuthoring.toggleDot(draft, Dot(2, 2)))
    }

    @Test
    fun edgesMoveOrDropTheDots() {
        val draft = Board(3, 3, listOf(Dot(1, 4), Dot(3, 3), Dot(5, 2)))
        assertEquals(Board(3, 2, listOf(Dot(3, 3), Dot(5, 2))), MiddleLoopAuthoring.removeEdgeCol(draft, left = false))
        assertEquals(Board(2, 3, listOf(Dot(1, 3), Dot(3, 2))), MiddleLoopAuthoring.removeEdgeRow(draft, top = true))
        assertEquals(Board(4, 3, listOf(Dot(3, 4), Dot(5, 3), Dot(7, 2))), MiddleLoopAuthoring.addRow(draft, top = true))
        assertEquals(Board(3, 4, draft.dots), MiddleLoopAuthoring.addCol(draft))
        assertEquals(Board(2, 2), MiddleLoopAuthoring.removeEdgeRow(Board(2, 2), top = false))
    }

    @Test
    fun problems() {
        assertEquals(listOf("No cells"), MiddleLoopAuthoring.problems(Board()))
        assertEquals(listOf("No dots"), MiddleLoopAuthoring.problems(Board(3, 3)))
        assertEquals(emptyList<String>(), MiddleLoopAuthoring.formatProblems(Board(3, 3)))
        val bad = Board(3, 3, listOf(Dot(2, 2), Dot(0, 1), Dot(1, 6), Dot(3, 3), Dot(3, 3)))
        val messages = listOf(
            "Dot at (2,2) is on a grid corner",
            "Dot at (0,1) is not inside the board",
            "Dot at (1,6) is not inside the board",
            "Two dots at (3,3)",
        )
        assertEquals(messages, MiddleLoopAuthoring.problems(bad))
        assertEquals(messages, MiddleLoopAuthoring.formatProblems(bad))
    }
}
