package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.puzzle.NikuzukeEngine.Board
import com.puzzleplatform.player.puzzle.NikuzukeEngine.Cell
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class NikuzukeAuthoringTest {

    // Unit tests run from the app module directory.
    private fun sample(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/nikuzuke/$name.canon.json").readText()) as JsonObject

    private fun board(cells: List<List<Int>>, vararg paths: List<Cell>) = Board(cells, paths.toList())

    private val three = listOf(listOf(0, 0, 0), listOf(0, 0, 0), listOf(0, 0, 0))

    @Test
    fun samplesRoundTripThroughTheDraft() {
        for ((name, size) in listOf("example" to 4, "board-nikuzuke-1" to 8, "board-nikuzuke-2" to 8)) {
            val canon = sample(name)
            val draft = BoardDraft.fromCanon(AuthoringType.NIKUZUKE, canon)
            assertEquals(name, CanonBoard(canon, size, size), draft.toCanon(AuthoringType.NIKUZUKE))
            assertEquals(name, emptyList<String>(), draft.problems(AuthoringType.NIKUZUKE))
            assertEquals(name, emptyList<String>(), draft.formatProblems(AuthoringType.NIKUZUKE))
        }
    }

    @Test
    fun cluesAndSegments() {
        val d = board(listOf(listOf(0, 0), listOf(0, 0)))
        assertEquals(listOf(listOf(0, 4), listOf(0, 0)), NikuzukeAuthoring.setClue(d, 1, 0, 4).cells)
        assertEquals(d, NikuzukeAuthoring.setClue(NikuzukeAuthoring.setClue(d, 1, 0, 4), 1, 0, null))
        assertEquals(12, NikuzukeAuthoring.parseClue("12"))
        assertEquals(null, NikuzukeAuthoring.parseClue(""))

        // Same as the web toggleSegment test.
        val on = NikuzukeAuthoring.toggleSegment(d, Cell(1, 0), Cell(0, 1))
        assertEquals(listOf(listOf(Cell(0, 1), Cell(1, 0))), on.skeletons)
        val two = NikuzukeAuthoring.toggleSegment(on, Cell(1, 1), Cell(1, 0))
        assertEquals(listOf(listOf(Cell(0, 1), Cell(1, 0), Cell(1, 1))), two.skeletons)
        val off = NikuzukeAuthoring.toggleSegment(NikuzukeAuthoring.toggleSegment(two, Cell(0, 1), Cell(1, 0)), Cell(1, 0), Cell(1, 1))
        assertEquals(emptyList<List<Cell>>(), off.skeletons)
        // Not a step: ignored.
        assertEquals(d, NikuzukeAuthoring.toggleSegment(d, Cell(0, 0), Cell(0, 0)))
    }

    @Test
    fun rowsAndColumnsMoveTheSkeletons() {
        val d = board(listOf(listOf(2, 0), listOf(0, 2)), listOf(Cell(0, 0), Cell(1, 1)))
        val taller = NikuzukeAuthoring.addRow(d, top = true)
        assertEquals(listOf(listOf(0, 0), listOf(2, 0), listOf(0, 2)), taller.cells)
        assertEquals(listOf(listOf(Cell(1, 0), Cell(2, 1))), taller.skeletons)
        assertEquals(d, NikuzukeAuthoring.removeRow(taller, 0))
        val wider = NikuzukeAuthoring.addCol(d, left = true)
        assertEquals(listOf(listOf(Cell(0, 1), Cell(1, 2))), wider.skeletons)
        assertEquals(d, NikuzukeAuthoring.removeCol(wider, 0))
        // Removing a row the skeleton crosses drops its segment.
        assertEquals(emptyList<List<Cell>>(), NikuzukeAuthoring.removeRow(d, 1).skeletons)
        assertEquals(d, NikuzukeAuthoring.addRow(d).let { NikuzukeAuthoring.removeRow(it, 2) })
    }

    @Test
    fun formatProblemsMatchTheWeb() {
        assertTrue(NikuzukeAuthoring.formatProblems(board(three, listOf(Cell(0, 0), Cell(2, 2)))).single().contains("jumps"))
        assertTrue(NikuzukeAuthoring.formatProblems(board(three, listOf(Cell(0, 0)))).single().contains("fewer than two"))
        assertTrue(NikuzukeAuthoring.formatProblems(board(three, listOf(Cell(0, 2), Cell(0, 3)))).single().contains("leaves the board"))
        assertTrue(
            NikuzukeAuthoring.formatProblems(board(three, listOf(Cell(0, 0), Cell(0, 1)), listOf(Cell(0, 1), Cell(0, 0))))
                .single().contains("twice"),
        )
        assertTrue(
            NikuzukeAuthoring.formatProblems(board(three, listOf(Cell(0, 0), Cell(1, 1), Cell(1, 0), Cell(0, 1))))
                .single().contains("crosses itself"),
        )
        val twoClues = board(
            listOf(listOf(2, 0, 0), listOf(0, 0, 3), listOf(0, 0, 4)),
            listOf(Cell(0, 0), Cell(0, 1)),
            listOf(Cell(0, 1), Cell(1, 2)),
        )
        assertTrue(NikuzukeAuthoring.formatProblems(twoClues).single().contains("passes through 2 clues"))
        assertEquals(setOf(0 to 0, 1 to 2), NikuzukeAuthoring.problemCells(twoClues))
    }

    @Test
    fun misreadWarnings() {
        assertEquals(listOf("No clues"), NikuzukeAuthoring.problems(board(three)))
        val small = board(listOf(listOf(2, 0, 0), listOf(0, 0, 0), listOf(0, 0, 7)), listOf(Cell(0, 0), Cell(1, 1), Cell(1, 2)))
        assertEquals(listOf("R1C1: 2 is smaller than its skeleton's 3 cells"), NikuzukeAuthoring.problems(small))
        assertEquals(emptyList<String>(), NikuzukeAuthoring.formatProblems(small))
        val sum = board(listOf(listOf(2, 0, 0), listOf(0, 0, 0), listOf(0, 0, 5)))
        assertEquals(listOf("The clues add up to 7, not the 9 cells of the board"), NikuzukeAuthoring.problems(sum))
    }
}
