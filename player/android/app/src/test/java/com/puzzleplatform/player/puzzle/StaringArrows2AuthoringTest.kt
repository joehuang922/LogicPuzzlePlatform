package com.puzzleplatform.player.puzzle

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class StaringArrows2AuthoringTest {

    // Unit tests run from the app module directory.
    private fun sample(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/staring-arrows-2/$name.canon.json").readText()) as JsonObject

    private val type = AuthoringType.STARING_ARROWS_2

    @Test
    fun samplesRoundTripThroughTheDraft() {
        for ((name, size) in listOf(
            "rule" to 4, "board-staring-arrows-2-1" to 4, "board-staring-arrows-2-2" to 6, "board-staring-arrows-2-3" to 8,
        )) {
            val canon = sample(name)
            val draft = BoardDraft.fromCanon(type, canon)
            assertEquals(name, CanonBoard(canon, size, size), draft.toCanon(type))
            assertEquals(name, emptyList<String>(), draft.problems(type))
            assertEquals(name, emptyList<String>(), draft.formatProblems(type))
        }
    }

    @Test
    fun cyclesCells() {
        var d = StaringArrows2Authoring.empty(2, 2)
        val seen = mutableListOf<Int>()
        repeat(7) {
            d = StaringArrows2Authoring.cycleCell(d, 0, 1)
            seen += d.cells[0][1]
        }
        assertEquals(listOf(5, 0, 1, 2, 3, 4, -1), seen)
        assertEquals(d, StaringArrows2Authoring.cycleCell(d, 5, 5))
        assertEquals(4, StaringArrows2Authoring.nextValue(-1, -1))
    }

    @Test
    fun resizesAtEveryEdge() {
        val base = StaringArrows2Engine.Board(listOf(listOf(1, -1), listOf(-1, -1)))
        val top = StaringArrows2Authoring.addRow(StaringArrows2Authoring.addCol(base, left = true), top = true)
        assertEquals(listOf(listOf(-1, -1, -1), listOf(-1, 1, -1), listOf(-1, -1, -1)), top.cells)
        val bottom = StaringArrows2Authoring.addRow(StaringArrows2Authoring.addCol(base))
        assertEquals(listOf(listOf(1, -1, -1), listOf(-1, -1, -1), listOf(-1, -1, -1)), bottom.cells)
        assertEquals(base, StaringArrows2Authoring.removeRow(StaringArrows2Authoring.removeCol(top, left = true), top = true))
        assertEquals(base, StaringArrows2Authoring.removeRow(base))
        assertEquals(base, StaringArrows2Authoring.removeCol(base))
    }

    @Test
    fun formatProblemsAndWarnings() {
        val big = StaringArrows2Engine.Board(listOf(listOf(3, -1), listOf(-1, -1)))
        assertEquals(listOf("The 3 at R1C1 has only 2 white neighbours"), StaringArrows2Authoring.formatProblems(big))
        assertEquals(setOf(0 to 0), StaringArrows2Authoring.problemCells(big))
        val ragged = StaringArrows2Engine.Board(listOf(listOf(-1, -1), listOf(-1)))
        assertEquals(listOf("The grid isn't rectangular"), StaringArrows2Authoring.formatProblems(ragged))
        assertEquals(listOf("No numbers"), StaringArrows2Authoring.problems(StaringArrows2Authoring.empty(2, 2)))
        val dark = StaringArrows2Engine.Board(listOf(listOf(5, 0), listOf(5, 5)))
        assertTrue("No white cells" in StaringArrows2Authoring.problems(dark))
    }
}
