package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.puzzle.IcebarnEngine.Opening
import com.puzzleplatform.player.puzzle.IcebarnEngine.Side
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.File

class IcebarnAuthoringTest {

    private fun canon(name: String) =
        // Unit tests run from the app module directory.
        Json.parseToJsonElement(File("../../../docs/icebarn/$name.canon.json").readText()) as JsonObject

    private val d = IcebarnAuthoring.draftFromCanon(canon("rules-example"))

    @Test
    fun samplesRoundTripThroughTheDraft() {
        for ((name, size) in listOf("rules-example" to 5, "board-icebarn-1" to 8, "board-icebarn-2" to 8, "board-icebarn-3" to 8)) {
            val canon = canon(name)
            val draft = BoardDraft.fromCanon(AuthoringType.ICEBARN, canon)
            assertEquals(CanonBoard(canon, size, size), draft.toCanon(AuthoringType.ICEBARN))
            assertEquals(emptyList<String>(), draft.problems(AuthoringType.ICEBARN))
            assertEquals(emptyList<String>(), draft.formatProblems(AuthoringType.ICEBARN))
        }
    }

    @Test
    fun tapsToggleIceCycleArrowsAndPlaceTags() {
        assertEquals(1, IcebarnAuthoring.toggleIce(d, 0, 0).cells[0][0])
        assertEquals(0, IcebarnAuthoring.toggleIce(d, 0, 1).cells[0][1])
        assertEquals(d, IcebarnAuthoring.toggleIce(d, 5, 0)) // off the board
        assertEquals(listOf(0, 0, 2, 0), IcebarnAuthoring.cycleArrow(d, "h:1,2").h[1])
        assertEquals(1, IcebarnAuthoring.cycleArrow(d, "v:2,4").v[2][4])
        assertEquals(Opening(Side.RIGHT, 3), IcebarnAuthoring.openingAt(5.4f, 3.5f, 5, 5))
        assertEquals(Opening(Side.TOP, 2), IcebarnAuthoring.openingAt(2.5f, 0.4f, 5, 5))
        assertNull(IcebarnAuthoring.openingAt(2.5f, 2.5f, 5, 5))
        assertNull(IcebarnAuthoring.openingAt(-0.5f, -0.5f, 5, 5))
    }

    @Test
    fun rowsAndColumnsComeAndGoAtTheEdgesWithTheTags() {
        for (first in listOf(true, false)) {
            val taller = IcebarnAuthoring.addRow(d, top = first)
            assertEquals(Opening(Side.RIGHT, if (first) 4 else 3), taller.out)
            assertEquals(d, IcebarnAuthoring.removeEdgeRow(taller, top = first))
            val wider = IcebarnAuthoring.addCol(d, left = first)
            assertEquals(Opening(Side.BOTTOM, if (first) 1 else 0), wider.entry)
            assertEquals(d, IcebarnAuthoring.removeEdgeCol(wider, left = first))
            for (b in listOf(taller, wider)) assertEquals(IcebarnAuthoring.draftFromCanon(IcebarnAuthoring.canonFromDraft(b)), b)
        }
        // IN's own column goes: it stays at the left end.
        assertEquals(Opening(Side.BOTTOM, 0), IcebarnAuthoring.removeEdgeCol(d, left = true).entry)
    }

    @Test
    fun formatProblemsAndWarnings() {
        assertEquals(listOf("IN and OUT are at the same place"), IcebarnAuthoring.formatProblems(d.copy(out = d.entry)))
        assertEquals(listOf("IN is off the board"), IcebarnAuthoring.formatProblems(d.copy(entry = Opening(Side.TOP, 5))))
        val plain = d.copy(cells = d.cells.map { row -> row.map { 0 } }, h = d.h.map { row -> row.map { 0 } }, v = d.v.map { row -> row.map { 0 } })
        assertEquals(listOf("No ice", "No arrows"), IcebarnAuthoring.problems(plain))
        // (1, 0) has the down arrow above it already.
        val clash = IcebarnAuthoring.cycleArrow(IcebarnAuthoring.cycleArrow(d, "h:1,0"), "h:1,0")
        assertEquals(listOf("Two arrows point into R2C1"), IcebarnAuthoring.problems(clash))
        assertEquals(listOf("No grid"), BoardDraft().problems(AuthoringType.ICEBARN))
    }

    @Test
    fun typeIsListed() = assertEquals(AuthoringType.ICEBARN, AuthoringType.forPuzzleType(79))
}
