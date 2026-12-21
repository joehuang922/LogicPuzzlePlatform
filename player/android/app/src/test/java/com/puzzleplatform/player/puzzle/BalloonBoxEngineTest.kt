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

class BalloonBoxEngineTest {

    // Unit tests run from the app module directory.
    private fun json(path: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/balloon-box/$path").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 70,
        puzzleTypeName = "balloon-box",
        puzzleTypeJpLabel = "風船箱",
        difficulty = 1,
        canonRepr = canon,
    )

    /** A sample's solution as userValues ("h:" / "v:" strings, "wh:" / "wv:" walls). */
    private fun solved(name: String): Map<String, Int> {
        val sol = json("$name.solution.json")
        val out = HashMap<String, Int>()
        for ((group, prefix) in listOf("lines" to "", "walls" to "w")) {
            val g = sol[group] as JsonObject
            for (kind in listOf("h", "v")) {
                (g[kind] as JsonArray).forEachIndexed { r, row ->
                    (row as JsonArray).forEachIndexed { c, x -> if ((x as JsonPrimitive).int == 1) out["$prefix$kind:$r,$c"] = 1 }
                }
            }
        }
        return out
    }

    private val samples = listOf("balloon-box-example") + (1..4).map { "balloon-box-board-$it" }
    private val ex = puzzle(json("balloon-box-example.canon.json"))

    @Test
    fun registered() {
        assertEquals(BalloonBoxEngine, PuzzleEngines.forType(70))
    }

    @Test
    fun samplesSolveAndRoundTrip() {
        for (name in samples) {
            val p = puzzle(json("$name.canon.json"))
            val values = solved(name)
            assertTrue(name, BalloonBoxEngine.isComplete(p, values))
            assertEquals(name, 100.0, BalloonBoxEngine.computeProgress(p, values), 0.0)
            val answer = BalloonBoxEngine.extractAnswer(p, values)
            assertEquals(name, json("$name.solution.json"), answer)
            assertEquals(name, values, BalloonBoxEngine.restoreUserValues(p, answer))
            val board = BalloonBoxEngine.parseBoard(p)
            val broken = BalloonBoxEngine.broken(board, BalloonBoxEngine.state(board.rows, board.cols, values))
            assertEquals(name, BalloonBoxEngine.Broken(emptySet(), emptySet(), emptySet()), broken)
        }
    }

    @Test
    fun incompleteAnswers() {
        val values = solved("balloon-box-example")
        assertFalse(BalloonBoxEngine.isComplete(ex, values - "wv:0,3")) // the right balloons merge
        assertFalse(BalloonBoxEngine.isComplete(ex, values - "v:3,4")) // 4's string is cut
        assertFalse(BalloonBoxEngine.isComplete(ex, values + ("wh:3,0" to 1))) // a wall inside a balloon
        assertFalse(BalloonBoxEngine.isComplete(ex, emptyMap()))
    }

    @Test
    fun progressCountsFinishedSets() {
        assertEquals(0.0, BalloonBoxEngine.computeProgress(ex, emptyMap()), 0.0)
        // 1 -> (1,1), a one-cell balloon: 2 of 25 cells.
        assertEquals(8.0, BalloonBoxEngine.computeProgress(ex, mapOf("h:1,1" to 1)), 0.0)
    }

    @Test
    fun brokenParts() {
        val board = BalloonBoxEngine.parseBoard(ex)
        // 3 -> (3,3) -> (2,3) -> (2,4): without walls the top-right grey area isn't a rectangle.
        val s = BalloonBoxEngine.state(5, 5, mapOf("h:3,2" to 1, "v:2,3" to 1, "h:2,3" to 1))
        val b = BalloonBoxEngine.broken(board, s)
        assertTrue(3 to 2 in b.numbers)
        assertEquals(1, b.balloons.size)
        val g = BalloonBoxEngine.broken(board, BalloonBoxEngine.state(5, 5, mapOf("v:3,0" to 1)))
        assertEquals(setOf(3 to 0, 4 to 0), g.cells)
    }

    @Test
    fun wallTaps() {
        val board = BalloonBoxEngine.parseBoard(ex)
        // Between (0,3) and (0,4), both grey.
        assertEquals("wv:0,3", BalloonBoxEngine.wallAt(board, 3.9f, 0.5f))
        assertEquals("wv:0,3", BalloonBoxEngine.wallAt(board, 4.1f, 0.5f))
        // Between (3,0) and (4,0).
        assertEquals("wh:3,0", BalloonBoxEngine.wallAt(board, 0.5f, 3.95f))
        assertNull(BalloonBoxEngine.wallAt(board, 3.5f, 0.5f)) // a cell's middle
        assertNull(BalloonBoxEngine.wallAt(board, 1.95f, 1.5f)) // grey (1,1) next to white (1,2)
    }
}
