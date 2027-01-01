package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.puzzle.CountryRoadEngine.Board
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class DotchiLoopAuthoringTest {

    /** A board from rows of ".", "O", "X" and rows of room letters. */
    private fun board(circles: String, rooms: String = circles.map { if (it == ' ') ' ' else 'a' }.joinToString("")): Board {
        val room = rooms.split(" ")
        return Board(
            cells = circles.split(" ").map { row -> row.map { ".OX".indexOf(it) } },
            h = room.zipWithNext { a, b -> a.indices.map { if (a[it] == b[it]) 0 else 1 } },
            v = room.map { row -> row.zipWithNext { a, b -> if (a == b) 0 else 1 } },
        )
    }

    @Test
    fun samplesRoundTripThroughTheDraft() {
        for (i in 1..3) {
            // Unit tests run from the app module directory.
            val text = File("../../../docs/dotchi-loop/board-dotchi-loop-$i.canon.json").readText()
            val canon = Json.parseToJsonElement(text) as JsonObject
            val draft = BoardDraft.fromCanon(AuthoringType.DOTCHI_LOOP, canon)
            assertEquals(CanonBoard(canon, 10, 10), draft.toCanon(AuthoringType.DOTCHI_LOOP))
            assertEquals(emptyList<String>(), draft.problems(AuthoringType.DOTCHI_LOOP))
            assertEquals(emptyList<String>(), draft.formatProblems(AuthoringType.DOTCHI_LOOP))
        }
    }

    @Test
    fun tapsCycleCirclesAndToggleWalls() {
        val d = board(".O. ...", "aab aab")
        val once = DotchiLoopAuthoring.cycleCircle(d, 0, 0)
        assertEquals(listOf(1, 1, 0), once.cells[0])
        assertEquals(listOf(2, 1, 0), DotchiLoopAuthoring.cycleCircle(once, 0, 0).cells[0])
        assertEquals(listOf(0, 2, 0), DotchiLoopAuthoring.cycleCircle(d, 0, 1).cells[0])
        assertEquals(d, DotchiLoopAuthoring.cycleCircle(DotchiLoopAuthoring.cycleCircle(once, 0, 0), 0, 0))
        assertEquals(d, DotchiLoopAuthoring.cycleCircle(d, 2, 0)) // off the board
        assertEquals(listOf(1, 1), DotchiLoopAuthoring.toggleWall(d, "v:0,0").v[0])
    }

    @Test
    fun rowsAndColumnsComeAndGoAtTheEdges() {
        val d = board(".O. ...", "aab aab")
        val taller = DotchiLoopAuthoring.addRow(d)
        assertEquals(3, taller.rows)
        assertEquals(emptyList<String>(), DotchiLoopAuthoring.problems(taller))
        assertEquals(d, DotchiLoopAuthoring.removeEdgeRow(taller, top = false))
        assertEquals(d, DotchiLoopAuthoring.removeEdgeCol(DotchiLoopAuthoring.addCol(d, left = true), left = true))
    }

    @Test
    fun formatProblemsAndWarnings() {
        val d = board("OO. OXO", "aab aab") // any number of circles in a room
        assertEquals(emptyList<String>(), DotchiLoopAuthoring.problems(d))
        val dangling = DotchiLoopAuthoring.toggleWall(d, "v:0,0")
        assertEquals(listOf("Wall at R1C1 doesn't close off a room"), DotchiLoopAuthoring.formatProblems(dangling))
        assertEquals(listOf("No white circles", "Only one room"), DotchiLoopAuthoring.problems(board("X.. ...")))
        assertEquals(listOf("No grid"), BoardDraft().problems(AuthoringType.DOTCHI_LOOP))
    }

    @Test
    fun typeIsListed() = assertEquals(AuthoringType.DOTCHI_LOOP, AuthoringType.forPuzzleType(77))
}
