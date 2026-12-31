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

class KurodokoEngineTest {

    // Unit tests run from the app module directory.
    private fun json(path: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/kurodoko/$path").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 73,
        puzzleTypeName = "kurodoko",
        puzzleTypeJpLabel = "黒どこ",
        difficulty = 1,
        canonRepr = canon,
    )

    private fun canon(vararg rows: List<Int>) =
        JsonObject(mapOf("cells" to JsonArray(rows.map { r -> JsonArray(r.map { JsonPrimitive(it) }) })))

    /** The sample's solution as player values: shaded non-clue cells, every other non-clue cell dotted. */
    private fun solved(name: String, p: Puzzle): Map<String, Int> {
        val board = KurodokoEngine.parseBoard(p)
        val out = HashMap<String, Int>()
        (json("$name.solution.json")["states"] as JsonArray).forEachIndexed { r, row ->
            (row as JsonArray).forEachIndexed { c, x ->
                if (!board.isClue(r, c)) out["$c,$r"] = if ((x as JsonPrimitive).int == 1) 1 else 2
            }
        }
        return out
    }

    private val samples = listOf("board-kurodoko-1", "board-kurodoko-3", "board-kurodoko-6")

    @Test
    fun registered() {
        assertEquals(KurodokoEngine, PuzzleEngines.forType(73))
    }

    @Test
    fun samplesSolveRoundTripAndBreakNothing() {
        for (name in samples) {
            val p = puzzle(json("$name.canon.json"))
            val values = solved(name, p)
            assertTrue(name, KurodokoEngine.isComplete(p, values))
            assertEquals(name, emptySet<Pair<Int, Int>>(), KurodokoEngine.brokenCells(KurodokoEngine.parseBoard(p), values))
            assertEquals(name, values, KurodokoEngine.restoreUserValues(p, KurodokoEngine.extractAnswer(p, values)))
            // Without its dots the answer is the saved solution.
            assertEquals(name, json("$name.solution.json")["states"],
                (KurodokoEngine.extractAnswer(p, values)["states"] as JsonArray).let { states ->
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
            assertFalse(key, KurodokoEngine.isComplete(p, values + (key to if (v == 1) 2 else 1)))
        }
        assertFalse(KurodokoEngine.isComplete(p, emptyMap()))
    }

    @Test
    fun clueCellsTakeNoInput() {
        val p = puzzle(canon(listOf(2, 0), listOf(0, 3)))
        assertNull(KurodokoEngine.shadeGroup(p, 0, 0))
        assertNull(KurodokoEngine.shadeGroup(p, 1, 1))
        assertEquals(ShadeGroup(listOf(1 to 0)), KurodokoEngine.shadeGroup(p, 1, 0))
        // A stray value on a clue cell is ignored.
        assertEquals(emptyMap<String, Int>(), KurodokoEngine.restoreUserValues(p, KurodokoEngine.extractAnswer(p, mapOf("0,0" to 2))))
    }

    @Test
    fun shadedCellsApartAndUnshadedConnected() {
        fun complete(clue: Int, vararg shaded: String) =
            KurodokoEngine.isComplete(puzzle(canon(listOf(clue, 0, 0, 0))), shaded.associateWith { 1 })
        assertFalse(complete(2, "2,0", "3,0"))
        assertFalse(complete(2, "2,0"))
        assertTrue(complete(3, "3,0"))
    }

    @Test
    fun brokenCellsMatchTheWeb() {
        fun broken(p: Puzzle, vararg values: Pair<String, Int>) =
            KurodokoEngine.brokenCells(KurodokoEngine.parseBoard(p), mapOf(*values))
        val three = puzzle(canon(listOf(0, 0, 0), listOf(0, 3, 0), listOf(0, 0, 0)))
        assertEquals(emptySet<Pair<Int, Int>>(), broken(three))
        assertEquals(setOf(0 to 0, 0 to 1), broken(three, "0,0" to 1, "1,0" to 1)) // touching
        assertEquals(setOf(0 to 0), broken(three, "1,0" to 1, "0,1" to 1)) // corner cut off
        assertEquals(emptySet<Pair<Int, Int>>(), broken(three, "1,0" to 2, "0,1" to 2))
        assertEquals(setOf(1 to 1), broken(three, "1,0" to 2, "0,1" to 2, "2,1" to 2)) // sees 4 already
        val four = puzzle(canon(listOf(0, 0, 0), listOf(0, 4, 0), listOf(0, 0, 0)))
        assertEquals(setOf(1 to 1), broken(four, "1,0" to 1, "1,2" to 1)) // 3 at most
        // Another clue in line is surely unshaded.
        assertEquals(setOf(0 to 0, 0 to 1), broken(puzzle(canon(listOf(2, 5, 0))), "2,0" to 2))
    }

    @Test
    fun progressCountsNonClueCells() {
        val p = puzzle(canon(listOf(1, 0), listOf(0, 0)))
        assertEquals(0.0, KurodokoEngine.computeProgress(p, emptyMap()), 1e-9)
        assertEquals(200.0 / 3, KurodokoEngine.computeProgress(p, mapOf("1,0" to 1, "0,1" to 2, "0,0" to 1)), 1e-9)
    }
}
