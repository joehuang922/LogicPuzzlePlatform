package com.puzzleplatform.player.puzzle

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.File

class ThreeWayRoadAuthoringTest {

    // Unit tests run from the app module directory.
    private fun sample(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/three-way-road/$name.canon.json").readText()) as JsonObject

    private val example = ThreeWayRoadAuthoring.draftFromCanon(sample("board-three-way-road-example"))

    @Test
    fun samplesRoundTripThroughTheDraft() {
        for ((name, size) in listOf("example" to 5, "1" to 6, "2" to 8, "3" to 8, "4" to 10, "5" to 10)) {
            val canon = sample("board-three-way-road-$name")
            val board = BoardDraft.fromCanon(AuthoringType.THREE_WAY_ROAD, canon)
            assertEquals(name, CanonBoard(canon, size, size), board.toCanon(AuthoringType.THREE_WAY_ROAD))
            assertEquals(name, emptyList<String>(), board.problems(AuthoringType.THREE_WAY_ROAD))
            assertEquals(name, emptyList<String>(), board.formatProblems(AuthoringType.THREE_WAY_ROAD))
        }
    }

    @Test
    fun tapsSnapToCentresEdgesAndCorners() {
        assertEquals(1 to 1, ThreeWayRoadAuthoring.nearestPoint(0.45f, 0.55f, 5, 5))
        assertEquals(2 to 1, ThreeWayRoadAuthoring.nearestPoint(0.5f, 1.05f, 5, 5))
        assertEquals(2 to 2, ThreeWayRoadAuthoring.nearestPoint(0.95f, 1.1f, 5, 5))
        assertNull(ThreeWayRoadAuthoring.nearestPoint(0.1f, 0.1f, 5, 5)) // the outer corner
        assertNull(ThreeWayRoadAuthoring.nearestPoint(4.9f, 2.5f, 5, 5)) // the outer border
    }

    @Test
    fun tapTogglesTrianglesAndCyclesCircles() {
        val withTri = ThreeWayRoadAuthoring.tap(example, 1, 1)
        assertEquals(listOf(0 to 0, 2 to 0, 2 to 2), withTri.triangles)
        assertEquals(example, ThreeWayRoadAuthoring.tap(withTri, 1, 1))
        fun color(d: ThreeWayRoadDraft) = d.circleAt(4, 4)?.color
        var d = ThreeWayRoadAuthoring.tap(example, 4, 4)
        assertEquals(KuralinEngine.WHITE_CIRCLE, color(d))
        d = ThreeWayRoadAuthoring.tap(d, 4, 4)
        assertEquals(KuralinEngine.GRAY_CIRCLE, color(d))
        d = ThreeWayRoadAuthoring.tap(d, 4, 4)
        assertEquals(KuralinEngine.BLACK_CIRCLE, color(d))
        assertEquals(example, ThreeWayRoadAuthoring.tap(d, 4, 4))
    }

    @Test
    fun rowsAndColumnsShiftTheClues() {
        val taller = ThreeWayRoadAuthoring.addRow(example, top = true)
        assertEquals(6, taller.rows)
        assertEquals(example.circles.map { it.dr + 2 }, taller.circles.map { it.dr })
        assertEquals(example.triangles.map { (r, c) -> r + 1 to c }, taller.triangles)
        assertEquals(example, ThreeWayRoadAuthoring.removeEdgeRow(taller, top = true))
        // Dropping the left column drops the ▽s in it.
        val narrower = ThreeWayRoadAuthoring.removeEdgeCol(example, left = true)
        assertEquals(listOf(2 to 1), narrower.triangles)
    }

    @Test
    fun problems() {
        assertEquals(listOf("No clues"), ThreeWayRoadAuthoring.problems(ThreeWayRoadDraft(3, 3)))
        val twice = example.copy(circles = example.circles + example.circles[0], triangles = example.triangles + (2 to 0))
        assertEquals(
            listOf("Two triangles at R3C1", "Two circles at (1,8)"),
            ThreeWayRoadAuthoring.formatProblems(twice),
        )
        val corner = example.copy(triangles = listOf(4 to 4))
        assertEquals(
            listOf("Triangle at R5C5 is in a corner (it can never have 3 white neighbours)"),
            ThreeWayRoadAuthoring.problems(corner),
        )
    }
}
