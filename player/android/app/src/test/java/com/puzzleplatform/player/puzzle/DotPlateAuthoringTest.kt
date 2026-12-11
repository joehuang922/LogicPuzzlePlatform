package com.puzzleplatform.player.puzzle

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class DotPlateAuthoringTest {

    // Unit tests run from the app module directory.
    private fun sample(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/dot-plate/$name.canon.json").readText()) as JsonObject

    @Test
    fun samplesRoundTripThroughTheDraft() {
        for ((name, size) in listOf("rule" to 4, "board-dot-plate-1" to 4, "board-dot-plate-2" to 6, "board-dot-plate-3" to 6)) {
            val canon = sample(name)
            val draft = BoardDraft.fromCanon(AuthoringType.DOT_PLATE, canon)
            assertEquals(name, CanonBoard(canon, size, size), draft.toCanon(AuthoringType.DOT_PLATE))
            assertEquals(name, emptyList<String>(), draft.problems(AuthoringType.DOT_PLATE))
            assertEquals(name, emptyList<String>(), draft.formatProblems(AuthoringType.DOT_PLATE))
        }
    }

    @Test
    fun togglesDotsAndLines() {
        var d = DotPlateAuthoring.empty(3, 3)
        d = DotPlateAuthoring.toggleDot(d, 1, 1)
        assertEquals(1, d.dots[1][1])
        d = DotPlateAuthoring.toggleLine(d, "h:0,0")
        d = DotPlateAuthoring.toggleLine(d, "v:2,1")
        assertEquals(1, d.h[0][0])
        assertEquals(1, d.v[2][1])
        assertEquals(d, DotPlateAuthoring.toggleLine(d, "h:5,5"))
        assertEquals(d, DotPlateAuthoring.toggleDot(d, 9, 9))
        d = DotPlateAuthoring.toggleLine(d, "h:0,0")
        assertEquals(0, d.h[0][0])
    }

    @Test
    fun resizesAtEveryEdgeKeepingTheShapesConsistent() {
        val base = DotPlateAuthoring.toggleLine(DotPlateAuthoring.toggleDot(DotPlateAuthoring.empty(3, 3), 1, 1), "v:0,0")
        for (top in listOf(true, false)) {
            val grown = DotPlateAuthoring.addRow(DotPlateAuthoring.addCol(base, top), top)
            assertEquals(4, grown.rows)
            assertEquals(4, grown.cols)
            assertTrue(DotPlateAuthoring.formatProblems(grown).isEmpty())
            val shrunk = DotPlateAuthoring.removeRow(DotPlateAuthoring.removeCol(grown, top), top)
            assertEquals(base, shrunk)
        }
        val two = DotPlateAuthoring.empty(2, 2)
        assertEquals(two, DotPlateAuthoring.removeRow(two))
        assertEquals(two, DotPlateAuthoring.removeCol(two, left = true))
    }

    @Test
    fun formatProblemsBlockAndWarningsDont() {
        val corner = DotPlateAuthoring.toggleDot(DotPlateAuthoring.empty(3, 3), 3, 3)
        assertEquals(1, DotPlateAuthoring.formatProblems(corner).size)
        assertEquals(setOf(3 to 3), DotPlateAuthoring.problemPoints(corner))
        val blank = DotPlateAuthoring.empty(3, 3)
        assertTrue(DotPlateAuthoring.formatProblems(blank).isEmpty())
        assertEquals(listOf("No dots"), DotPlateAuthoring.problems(blank))
    }
}
