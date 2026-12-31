package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.SukoroEngine.CIRCLE
import com.puzzleplatform.player.puzzle.SukoroEngine.CROSS
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class SukoroEngineTest {

    // Unit tests run from the app module directory.
    private fun json(path: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/sukoro/$path").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 74,
        puzzleTypeName = "sukoro",
        puzzleTypeJpLabel = "数コロ",
        difficulty = 1,
        canonRepr = canon,
    )

    private fun puzzle(vararg rows: List<Int>) =
        puzzle(JsonObject(mapOf("cells" to JsonArray(rows.map { r -> JsonArray(r.map { JsonPrimitive(it) }) }))))

    private fun broken(p: Puzzle, values: Map<String, Int>) = SukoroEngine.brokenCells(SukoroEngine.parseBoard(p), values)

    /** Each sample with its solution as player values, every empty cell crossed. */
    private val samples = listOf("board-sukoro-1", "board-sukoro-2", "board-sukoro-3").map { name ->
        val p = puzzle(json("$name.canon.json"))
        val board = SukoroEngine.parseBoard(p)
        val values = HashMap(SukoroEngine.restoreUserValues(p, json("$name.solution.json")))
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            if (!board.isGiven(r, c)) values.putIfAbsent("$c,$r", CROSS)
        }
        Triple(name, p, values as Map<String, Int>)
    }

    @Test
    fun registered() {
        assertEquals(SukoroEngine, PuzzleEngines.forType(74))
    }

    @Test
    fun samplesSolveRoundTripAndBreakNothing() {
        for ((name, p, values) in samples) {
            assertTrue(name, SukoroEngine.isComplete(p, values))
            assertTrue(name, SukoroEngine.isComplete(p, values.filterValues { it != CROSS }))
            assertEquals(name, emptySet<Pair<Int, Int>>(), broken(p, values))
            val answer = SukoroEngine.extractAnswer(p, values)
            assertEquals(name, json("$name.solution.json")["numbers"], answer["numbers"])
            assertEquals(name, values, SukoroEngine.restoreUserValues(p, answer))
            assertEquals(name, 100.0, SukoroEngine.computeProgress(p, values), 1e-9)
        }
    }

    @Test
    fun oneCellChangedBreaksTheSolution() {
        val (_, p, values) = samples[0]
        for ((key, was) in values) for (v in 1..CROSS) {
            if (v == was || (v == CIRCLE && was == CROSS)) continue
            assertFalse("$key $v", SukoroEngine.isComplete(p, values + (key to v)))
        }
    }

    @Test
    fun wantsOneConnectedGroup() {
        assertTrue(SukoroEngine.isComplete(puzzle(listOf(1, 0, 0)), mapOf("1,0" to 2, "2,0" to 1)))
        assertFalse(SukoroEngine.isComplete(puzzle(listOf(0, 0, 0)), emptyMap()))
        assertFalse(SukoroEngine.isComplete(puzzle(listOf(1, 2, 1), listOf(0, 0, 0), listOf(1, 2, 1)), emptyMap()))
    }

    @Test
    fun marksOnlyWhatIsAlreadyWrong() {
        val p = puzzle(listOf(0, 0, 0), listOf(0, 2, 0), listOf(0, 0, 0))
        val middle = setOf(1 to 1)
        assertEquals(emptySet<Pair<Int, Int>>(), broken(p, emptyMap()))
        assertEquals(setOf(0 to 1, 1 to 1), broken(p, mapOf("1,0" to 2)))
        assertEquals(emptySet<Pair<Int, Int>>(), broken(p, mapOf("1,0" to CIRCLE, "0,1" to CIRCLE)))
        assertEquals(middle, broken(p, mapOf("1,0" to CIRCLE, "0,1" to CIRCLE, "2,1" to CIRCLE)))
        assertEquals(emptySet<Pair<Int, Int>>(), broken(p, mapOf("1,0" to CROSS, "0,1" to CROSS)))
        assertEquals(middle, broken(p, mapOf("1,0" to CROSS, "0,1" to CROSS, "2,1" to CROSS)))
        // The lone circle is cut off (and the 2 has one neighbour left).
        assertEquals(setOf(0 to 1, 0 to 3), broken(puzzle(listOf(1, 0, 0, 0)), mapOf("1,0" to 2, "2,0" to CROSS, "3,0" to CIRCLE)))
    }

    @Test
    fun valuesStayOffGivensAndCirclesAreNotProgress() {
        val p = puzzle(listOf(2, 0, 0), listOf(0, 0, 1))
        val values = mapOf("0,0" to 1, "1,0" to 3, "2,0" to CROSS, "0,1" to CIRCLE, "1,1" to 9)
        assertEquals(50.0, SukoroEngine.computeProgress(p, values), 1e-9)
        assertEquals(
            mapOf("1,0" to 3, "2,0" to CROSS, "0,1" to CIRCLE),
            SukoroEngine.restoreUserValues(p, SukoroEngine.extractAnswer(p, values)),
        )
    }
}
