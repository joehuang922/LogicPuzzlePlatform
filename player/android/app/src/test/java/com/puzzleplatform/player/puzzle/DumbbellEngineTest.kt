package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.DumbbellEngine.Dumbbell
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.int
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class DumbbellEngineTest {

    // Unit tests run from the app module directory.
    private fun json(path: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/dumbbell/$path").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 57,
        puzzleTypeName = "dumbbell",
        puzzleTypeJpLabel = "ダンベル",
        difficulty = 1,
        canonRepr = canon,
    )

    private fun solved(name: String): Map<String, Int> =
        (json("$name.solution.json")["dumbbells"] as JsonArray).associate { el ->
            val n = (el as JsonArray).map { (it as JsonPrimitive).int }
            Dumbbell(n[0], n[1], n[2], n[3]).key to 1
        }

    private val samples = listOf("example", "1", "2", "3", "4").map { "board-dumbbell-$it" }
    private val ex = puzzle(json("board-dumbbell-example.canon.json"))
    private val exBoard = DumbbellEngine.parseBoard(ex)

    @Test
    fun registered() {
        assertEquals(DumbbellEngine, PuzzleEngines.forType(57))
    }

    @Test
    fun samplesSolveAndRoundTrip() {
        for (name in samples) {
            val p = puzzle(json("$name.canon.json"))
            val values = solved(name) + (DumbbellEngine.markKey(0, 1) to 1)
            assertTrue(name, DumbbellEngine.isComplete(p, values))
            assertEquals(100.0, DumbbellEngine.computeProgress(p, values), 1e-9)
            assertEquals(name, values, DumbbellEngine.restoreUserValues(p, DumbbellEngine.extractAnswer(p, values)))
        }
    }

    @Test
    fun dumbbellShapes() {
        assertEquals(listOf(0 to 0, 0 to 1, 0 to 2), Dumbbell(0, 0, 0, 2).cells())
        assertEquals(4, Dumbbell(4, 1, 1, 1).cells()?.size)
        assertNull(Dumbbell(0, 0, 0, 1).cells())
        assertNull(Dumbbell(0, 0, 2, 2).cells())
        assertEquals("d:0,0,0,2", Dumbbell(0, 2, 0, 0).key)
    }

    @Test
    fun wrongFinishesAreIncomplete() {
        val values = solved("board-dumbbell-example")
        assertFalse(DumbbellEngine.isComplete(ex, emptyMap()))
        // The 5 room's dumbbell one cell short.
        assertFalse(DumbbellEngine.isComplete(ex, values - "d:0,4,4,4" + ("d:0,4,3,4" to 1)))
        // An extra dumbbell over the others.
        assertFalse(DumbbellEngine.isComplete(ex, values + ("d:2,0,2,2" to 1)))
    }

    @Test
    fun placingAndTapping() {
        var values = emptyMap<String, Int>()
        fun apply(changes: Map<String, Int>) {
            val next = values.toMutableMap()
            for ((k, v) in changes) if (v == 0) next.remove(k) else next[k] = v
            values = next
        }
        apply(DumbbellEngine.placeChanges(exBoard, values, Dumbbell(0, 2, 0, 0)))
        assertEquals(mapOf("d:0,0,0,2" to 1), values)
        assertEquals(emptyMap<String, Int>(), DumbbellEngine.placeChanges(exBoard, values, Dumbbell(0, 0, 0, 1)))
        apply(DumbbellEngine.placeChanges(exBoard, values, Dumbbell(0, 1, 3, 1))) // crosses: replaces
        assertEquals(mapOf("d:0,1,3,1" to 1), values)
        apply(DumbbellEngine.tapChanges(exBoard, values, 2, 1)) // on it: removes
        assertEquals(emptyMap<String, Int>(), values)
        apply(DumbbellEngine.tapChanges(exBoard, values, 2, 2)) // empty: ×
        assertEquals(mapOf("x:2,2" to 1), values)
        apply(DumbbellEngine.tapChanges(exBoard, values, 2, 2))
        assertEquals(emptyMap<String, Int>(), values)
    }

    @Test
    fun liveValidation() {
        val clean = DumbbellEngine.brokenClues(exBoard, solved("board-dumbbell-example"))
        assertTrue(clean.rooms.isEmpty() && clean.numbers.isEmpty() && clean.circles.isEmpty() && clean.cells.isEmpty())
        assertTrue((0 to 3) in DumbbellEngine.brokenClues(exBoard, mapOf("d:0,4,3,4" to 1)).numbers)
        val two = DumbbellEngine.brokenClues(exBoard, mapOf("d:1,3,3,3" to 1, "d:2,1,2,4" to 1))
        assertTrue(two.rooms.isNotEmpty() && (2 to 3) in two.cells)
        assertTrue((0 to 0) in DumbbellEngine.brokenClues(exBoard, mapOf("d:0,0,0,2" to 1, "d:1,0,4,0" to 1)).circles)
    }

    @Test
    fun progressCountsRooms() {
        assertEquals(0.0, DumbbellEngine.computeProgress(ex, emptyMap()), 1e-9)
        assertEquals(25.0, DumbbellEngine.computeProgress(ex, mapOf("d:0,0,0,2" to 1)), 1e-9)
    }
}
