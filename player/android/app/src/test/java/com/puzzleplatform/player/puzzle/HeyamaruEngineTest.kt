package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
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

class HeyamaruEngineTest {

    // Unit tests run from the app module directory.
    private fun json(path: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/heyamaru/$path").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 55,
        puzzleTypeName = "heyamaru",
        puzzleTypeJpLabel = "へやまる",
        difficulty = 1,
        canonRepr = canon,
    )

    private fun canon(width: Int, height: Int, vararg rooms: List<Int?>) = JsonObject(
        mapOf(
            "width" to JsonPrimitive(width),
            "height" to JsonPrimitive(height),
            "rooms" to JsonArray(rooms.map { (r, c, w, h, clue) ->
                JsonObject(
                    mapOf("r" to JsonPrimitive(r), "c" to JsonPrimitive(c), "w" to JsonPrimitive(w), "h" to JsonPrimitive(h)) +
                        (clue?.let { mapOf("clue" to JsonPrimitive(it)) } ?: emptyMap())
                )
            }),
        )
    )

    private val samples = listOf("example", "board-heyamaru-1", "board-heyamaru-2")

    /** The sample's solution circles as player values. */
    private fun solved(name: String): Map<String, Int> {
        val out = HashMap<String, Int>()
        (json("$name.solution.json")["states"] as JsonArray).forEachIndexed { r, row ->
            (row as JsonArray).forEachIndexed { c, x -> (x as JsonPrimitive).int.takeIf { it != 0 }?.let { out["$c,$r"] = it } }
        }
        return out
    }

    @Test
    fun samplesSolveAndRoundTrip() {
        for (name in samples) {
            val p = puzzle(json("$name.canon.json"))
            val values = solved(name)
            assertTrue(name, HeyamaruEngine.isComplete(p, values))
            val answer = HeyamaruEngine.extractAnswer(p, values)
            assertEquals(name, json("$name.solution.json"), answer)
            assertEquals(name, values, HeyamaruEngine.restoreUserValues(p, answer))
            val board = HeyamaruEngine.parseBoard(p)
            val errors = HeyamaruEngine.errors(board, HeyamaruEngine.states(board, values))
            assertEquals(name, emptySet<Int>(), errors.rooms)
            assertEquals(name, emptySet<Pair<Int, Int>>(), errors.cells)
        }
    }

    @Test
    fun dotsCountAsNoCircleAndAChangedCircleFails() {
        val p = puzzle(json("example.canon.json"))
        val values = solved("example")
        val dotted = values + (0 until 5).flatMap { r -> (0 until 5).map { c -> "$c,$r" } }.filter { it !in values }.associateWith { 3 }
        assertTrue(HeyamaruEngine.isComplete(p, dotted))
        assertEquals(100.0, HeyamaruEngine.computeProgress(p, dotted), 1e-9)
        assertFalse(HeyamaruEngine.isComplete(p, values + ("2,0" to 2)))
    }

    @Test
    fun progressCountsDecidedCells() {
        val p = puzzle(canon(3, 1, listOf(0, 0, 2, 1, 2), listOf(0, 2, 1, 1, null)))
        assertEquals(200.0 / 3, HeyamaruEngine.computeProgress(p, mapOf("0,0" to 2, "2,0" to 3)), 1e-9)
        assertEquals(0.0, HeyamaruEngine.computeProgress(p, emptyMap()), 1e-9)
        assertEquals(0.0, HeyamaruEngine.computeProgress(p, mapOf("9,9" to 1)), 1e-9)
    }

    @Test
    fun errorsMatchTheWebBoard() {
        val strip = HeyamaruEngine.parseBoard(puzzle(canon(3, 1, listOf(0, 0, 2, 1, 2), listOf(0, 2, 1, 1, null))))
        fun rooms(vararg s: Int) = HeyamaruEngine.errors(strip, arrayOf(s)).rooms
        assertEquals(emptySet<Int>(), rooms(2, 0, 1))
        assertEquals(emptySet<Int>(), rooms(2, 3, 0))
        assertEquals(setOf(0), rooms(1, 3, 0))
        assertEquals(emptySet<Int>(), rooms(1, 0, 0))
        assertEquals(setOf(0), rooms(2, 1, 0))
        assertEquals(setOf(0 to 0, 0 to 1), HeyamaruEngine.errors(strip, arrayOf(intArrayOf(1, 1, 0))).cells)

        val wide = HeyamaruEngine.parseBoard(puzzle(canon(5, 1, listOf(0, 0, 5, 1, null))))
        assertEquals(setOf(0 to 0, 0 to 4), HeyamaruEngine.errors(wide, arrayOf(intArrayOf(2, 0, 0, 3, 2))).cells)
        assertEquals(emptySet<Pair<Int, Int>>(), HeyamaruEngine.errors(wide, arrayOf(intArrayOf(2, 0, 1, 0, 2))).cells)
    }

    @Test
    fun openCellsMustConnect() {
        assertFalse(HeyamaruEngine.openCellsConnected(arrayOf(intArrayOf(0, 1, 0))))
        assertTrue(HeyamaruEngine.openCellsConnected(arrayOf(intArrayOf(0, 3, 0), intArrayOf(1, 0, 0))))
    }

    @Test
    fun tapCyclesFourStates() {
        assertEquals(listOf(1, 2, 3, 0), (0..3).map(HeyamaruEngine::nextState))
    }

    @Test
    fun registeredWithNoThumbnail() {
        assertEquals(HeyamaruEngine, PuzzleEngines.forType(55))
        val p = puzzle(json("example.canon.json"))
        assertNull(HeyamaruEngine.renderThumbnail(p, HeyamaruEngine.extractAnswer(p, solved("example"))))
    }
}
