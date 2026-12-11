package com.puzzleplatform.player.puzzle

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class FakeArrowAuthoringTest {

    // Unit tests run from the app module directory.
    private fun sample(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/fake-arrow/$name.canon.json").readText()) as JsonObject

    private val rule = FakeArrowAuthoring.draftFromCanon(sample("rule"))

    @Test
    fun samplesRoundTripThroughTheDraft() {
        val names = File("../../../docs/fake-arrow").listFiles()!!.map { it.name }
            .filter { it.endsWith(".canon.json") }.map { it.removeSuffix(".canon.json") }
        assertEquals(6, names.size)
        for (name in names) {
            val canon = sample(name)
            val board = BoardDraft.fromCanon(AuthoringType.FAKE_ARROW, canon)
            val d = board.fakeArrow
            assertEquals(name, CanonBoard(canon, d.cols, d.rows), board.toCanon(AuthoringType.FAKE_ARROW))
            assertEquals(name, emptyList<String>(), board.problems(AuthoringType.FAKE_ARROW))
        }
    }

    @Test
    fun edits() {
        var d = FakeArrowAuthoring.cycleArrow(rule, 0, 0)
        assertEquals(1, d.number(0, 0))
        repeat(4) { d = FakeArrowAuthoring.cycleArrow(d, 0, 0) }
        assertEquals(rule, d)
        assertEquals(4, FakeArrowAuthoring.cycleArrow(rule, 0, 0, back = true).number(0, 0))
        assertEquals(rule, FakeArrowAuthoring.cycleArrow(rule, 9, 9))
        d = FakeArrowAuthoring.toggleWall(rule, "v:0,0")
        assertEquals(1, d.v[0][0])
        d = FakeArrowAuthoring.addRow(rule)
        assertEquals(5, d.rows)
        assertEquals(rule, FakeArrowAuthoring.removeEdgeRow(d, top = false))
        assertEquals(5, FakeArrowAuthoring.addCol(rule).cols)
    }

    @Test
    fun formatProblemsBlockAndWarningsDont() {
        // A stray wall stops halfway through a room.
        val stray = FakeArrowAuthoring.toggleWall(rule, "v:2,0")
        assertTrue(FakeArrowAuthoring.formatProblems(stray).any { "doesn't close off a room" in it })
        // A new row is walled off as its own room, with no arrow.
        val added = FakeArrowAuthoring.addRow(rule)
        assertEquals(listOf("The room at R5C1 has no arrow"), FakeArrowAuthoring.formatProblems(added))
        assertEquals(setOf(4 to 0, 4 to 1, 4 to 2, 4 to 3), FakeArrowAuthoring.unarmedCells(added))
        // One room: only a warning.
        val one = rule.copy(h = rule.h.map { row -> row.map { 0 } }, v = rule.v.map { row -> row.map { 0 } })
        assertEquals(emptyList<String>(), FakeArrowAuthoring.formatProblems(one))
        assertEquals(listOf("Only one room"), FakeArrowAuthoring.problems(one))
    }
}
