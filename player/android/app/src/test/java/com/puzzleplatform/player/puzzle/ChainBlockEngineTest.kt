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

class ChainBlockEngineTest {

    // Unit tests run from the app module directory.
    private fun json(path: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/chain-block/$path").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 51,
        puzzleTypeName = "chain-block",
        puzzleTypeJpLabel = "チェンブロ",
        difficulty = 1,
        canonRepr = canon,
    )

    private fun canon(vararg rows: List<Int>) =
        JsonObject(mapOf("cells" to JsonArray(rows.map { r -> JsonArray(r.map { JsonPrimitive(it) }) })))

    /** The sample's solution as player values: shaded non-clue cells, every other non-clue cell dotted. */
    private fun solved(name: String, p: Puzzle): Map<String, Int> {
        val board = ChainBlockEngine.parseBoard(p)
        val out = HashMap<String, Int>()
        (json("$name.solution.json")["states"] as JsonArray).forEachIndexed { r, row ->
            (row as JsonArray).forEachIndexed { c, x ->
                if (!board.isClue(r, c)) out["$c,$r"] = if ((x as JsonPrimitive).int == 1) 1 else 2
            }
        }
        return out
    }

    private val samples = listOf("board-chain-block-1", "board-chain-block-2", "board-chain-block-3")

    @Test
    fun registered() {
        assertEquals(ChainBlockEngine, PuzzleEngines.forType(51))
    }

    @Test
    fun samplesSolveRoundTripAndBreakNothing() {
        for (name in samples) {
            val p = puzzle(json("$name.canon.json"))
            val values = solved(name, p)
            assertTrue(name, ChainBlockEngine.isComplete(p, values))
            assertEquals(name, emptySet<Pair<Int, Int>>(), ChainBlockEngine.brokenCells(ChainBlockEngine.parseBoard(p), values))
            assertEquals(name, values, ChainBlockEngine.restoreUserValues(p, ChainBlockEngine.extractAnswer(p, values)))
            // The answer writes clue cells as shaded, matching the saved solution.
            assertEquals(name, json("$name.solution.json")["states"],
                (ChainBlockEngine.extractAnswer(p, values)["states"] as JsonArray).let { states ->
                    JsonArray(states.map { row -> JsonArray((row as JsonArray).map { if ((it as JsonPrimitive).int == 2) JsonPrimitive(0) else it }) })
                })
        }
    }

    @Test
    fun oneCellChangedBreaksTheSolution() {
        val name = samples[0]
        val p = puzzle(json("$name.canon.json"))
        val values = solved(name, p)
        for ((key, v) in values) {
            assertFalse(key, ChainBlockEngine.isComplete(p, values + (key to if (v == 1) 2 else 1)))
        }
        assertFalse(ChainBlockEngine.isComplete(p, emptyMap()))
    }

    @Test
    fun clueCellsTakeNoInput() {
        val p = puzzle(canon(listOf(2, 0), listOf(0, -1)))
        assertNull(ChainBlockEngine.shadeGroup(p, 0, 0))
        assertNull(ChainBlockEngine.shadeGroup(p, 1, 1))
        assertEquals(ShadeGroup(listOf(1 to 0)), ChainBlockEngine.shadeGroup(p, 1, 0))
        // A stray value on a clue cell is ignored.
        assertEquals(emptyMap<String, Int>(), ChainBlockEngine.restoreUserValues(p, ChainBlockEngine.extractAnswer(p, mapOf("0,0" to 2))))
    }

    @Test
    fun shapesMatchUnderRotationAndReflection() {
        val l = listOf(0 to 0, 1 to 0, 2 to 0, 2 to 1)
        val j = listOf(5 to 5, 5 to 6, 5 to 7, 4 to 7)
        val t = listOf(0 to 0, 0 to 1, 0 to 2, 1 to 1)
        assertEquals(ChainBlockEngine.shapeKey(l), ChainBlockEngine.shapeKey(j))
        assertFalse(ChainBlockEngine.shapeKey(l) == ChainBlockEngine.shapeKey(t))
    }

    @Test
    fun sameShapeAllowedOnlyInDifferentChains() {
        // Monomino + domino per chain, both chains alike: solved.
        val p = puzzle(canon(listOf(1, 0, 0, 0, 1), listOf(0, -1, 0, -1, 0), listOf(0, 0, 0, 0, 0)))
        val v = mapOf("1,0" to 2, "2,0" to 2, "3,0" to 2, "0,1" to 2, "2,1" to 2, "4,1" to 2,
            "0,2" to 2, "1,2" to 1, "2,2" to 2, "3,2" to 1, "4,2" to 2)
        assertTrue(ChainBlockEngine.isComplete(p, v))
        // Two monominoes in one chain: not.
        val q = puzzle(canon(listOf(1, 0, 0, 0, 1), listOf(0, -1, 0, -1, 0)))
        assertFalse(ChainBlockEngine.isComplete(q, mapOf("1,0" to 2, "2,0" to 2, "3,0" to 2, "0,1" to 2, "2,1" to 2, "4,1" to 2)))
    }

    @Test
    fun brokenCellsMatchTheWeb() {
        val p = puzzle(canon(listOf(2, 0, 0, 0), listOf(0, 0, 0, 0), listOf(0, 0, -1, 0)))
        val b = ChainBlockEngine.parseBoard(p)
        assertTrue((0 to 0) in ChainBlockEngine.brokenCells(b, mapOf("1,0" to 1, "2,0" to 1))) // too big
        assertTrue((0 to 0) in ChainBlockEngine.brokenCells(b, mapOf("1,0" to 2, "0,1" to 2))) // closed short
        assertTrue((0 to 3) in ChainBlockEngine.brokenCells(b, mapOf("3,0" to 1, "2,0" to 2, "3,1" to 2))) // no clue
        assertTrue((2 to 2) in ChainBlockEngine.brokenCells(b, mapOf("0,1" to 1, "0,2" to 1, "1,2" to 1))) // two clues
        assertTrue((2 to 2) in ChainBlockEngine.brokenCells(b, mapOf("1,2" to 2, "3,2" to 2, "2,1" to 2, "1,1" to 2, "3,1" to 2))) // lonely
        assertEquals(emptySet<Pair<Int, Int>>(), ChainBlockEngine.brokenCells(b, emptyMap()))
    }

    @Test
    fun progressCountsNonClueCells() {
        val p = puzzle(canon(listOf(1, 0), listOf(0, 0)))
        assertEquals(0.0, ChainBlockEngine.computeProgress(p, emptyMap()), 1e-9)
        assertEquals(200.0 / 3, ChainBlockEngine.computeProgress(p, mapOf("1,0" to 1, "0,1" to 2, "0,0" to 1)), 1e-9)
    }
}
