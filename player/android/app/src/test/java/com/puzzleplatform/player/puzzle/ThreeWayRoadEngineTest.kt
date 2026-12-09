package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.int
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class ThreeWayRoadEngineTest {

    // Unit tests run from the app module directory.
    private fun json(path: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/three-way-road/$path").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 56,
        puzzleTypeName = "three-way-road",
        puzzleTypeJpLabel = "サンサロード",
        difficulty = 1,
        canonRepr = canon,
    )

    private fun solved(name: String): Map<String, Int> {
        val out = HashMap<String, Int>()
        (json("$name.solution.json")["cells"] as JsonArray).forEachIndexed { r, row ->
            (row as JsonArray).forEachIndexed { c, x -> if ((x as JsonPrimitive).int == 1) out["$c,$r"] = 1 }
        }
        return out
    }

    private val samples = listOf("example", "1", "2", "3", "4", "5").map { "board-three-way-road-$it" }
    private val ex = puzzle(json("board-three-way-road-example.canon.json"))
    private val exBoard = ThreeWayRoadEngine.parseBoard(ex)

    @Test
    fun registered() {
        assertEquals(ThreeWayRoadEngine, PuzzleEngines.forType(56))
    }

    @Test
    fun samplesSolveAndRoundTrip() {
        for (name in samples) {
            val p = puzzle(json("$name.canon.json"))
            val values = solved(name)
            assertTrue(name, ThreeWayRoadEngine.isComplete(p, values))
            // Dots count as white.
            val board = ThreeWayRoadEngine.parseBoard(p)
            val dotted = values.toMutableMap()
            for (r in 0 until board.rows) for (c in 0 until board.cols) {
                if ("$c,$r" !in values && (r to c) !in board.triangles) dotted["$c,$r"] = ThreeWayRoadEngine.DOT
            }
            assertTrue(name, ThreeWayRoadEngine.isComplete(p, dotted))
            assertEquals(100.0, ThreeWayRoadEngine.computeProgress(p, dotted), 1e-9)
            assertEquals(name, dotted, ThreeWayRoadEngine.restoreUserValues(p, ThreeWayRoadEngine.extractAnswer(p, dotted)))
        }
    }

    @Test
    fun brokenFinishesAreIncomplete() {
        val values = solved("board-three-way-road-example")
        assertFalse(ThreeWayRoadEngine.isComplete(ex, emptyMap())) // 2x2 white blocks
        assertFalse(ThreeWayRoadEngine.isComplete(ex, values + ("0,2" to 1))) // a shaded triangle
        assertFalse(ThreeWayRoadEngine.isComplete(ex, values + ("2,0" to 1))) // R1C2, R1C4 left with 1 white neighbour
        assertFalse(ThreeWayRoadEngine.isComplete(ex, values - "1,1")) // the black circle loses its majority
        val split = ThreeWayRoadEngine.Board(2, 3, emptySet(), emptyList())
        assertFalse(ThreeWayRoadEngine.whitesConnected(split, arrayOf(intArrayOf(0, 1, 0), intArrayOf(0, 1, 0))))
    }

    @Test
    fun liveValidation() {
        val clean = ThreeWayRoadEngine.brokenClues(exBoard, solved("board-three-way-road-example"))
        assertTrue(clean.circles.isEmpty() && clean.cells.isEmpty())
        // The black circle (index 1) on R2C2|R2C3 with R2C2 dotted.
        assertTrue(1 in ThreeWayRoadEngine.brokenClues(exBoard, mapOf("1,1" to 2)).circles)
        // The ▽ at R3C3 with four white neighbours.
        val four = mapOf("2,1" to 2, "2,3" to 2, "1,2" to 2, "3,2" to 2)
        assertTrue((2 to 2) in ThreeWayRoadEngine.brokenClues(exBoard, four).cells)
        // A dot boxed in by shaded cells.
        val boxed = mapOf("0,0" to 2, "1,0" to 1, "0,1" to 1)
        assertTrue((0 to 0) in ThreeWayRoadEngine.brokenClues(exBoard, boxed).cells)
        // A 2x2 of dots.
        val block = mapOf("3,3" to 2, "4,3" to 2, "3,4" to 2, "4,4" to 2)
        assertTrue((4 to 4) in ThreeWayRoadEngine.brokenClues(exBoard, block).cells)
    }

    @Test
    fun progressAndInput() {
        assertEquals(0.0, ThreeWayRoadEngine.computeProgress(ex, emptyMap()), 1e-9)
        assertEquals(200.0 / 23, ThreeWayRoadEngine.computeProgress(ex, mapOf("0,0" to 1, "1,0" to 2)), 1e-9)
        assertEquals(mapOf("0,0" to 1), ShadeCycle.tap(ThreeWayRoadEngine, ex, emptyMap(), 0, 0))
        // The ▽ at R3C1 takes no input.
        assertEquals(emptyMap<String, Int>(), ShadeCycle.tap(ThreeWayRoadEngine, ex, emptyMap(), 0, 2))
    }
}
