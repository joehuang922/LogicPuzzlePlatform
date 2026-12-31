package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.int
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class YajisanKazusanEngineTest {

    // Unit tests run from the app module directory.
    private fun json(path: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/yajisan-kazusan/$path").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 75,
        puzzleTypeName = "yajisan-kazusan",
        puzzleTypeJpLabel = "やじさんかずさん",
        difficulty = 1,
        canonRepr = canon,
    )

    /** A board from rows of clues such as "2>" ("^", "v", "<", ">"), "." for none. */
    private fun board(vararg rows: String): Puzzle {
        val dirs = mapOf('^' to "up", 'v' to "down", '<' to "left", '>' to "right")
        val cells = rows.map { row ->
            JsonArray(row.split(" ").map {
                if (it == ".") JsonNull
                else JsonObject(mapOf("dir" to JsonPrimitive(dirs[it.last()]), "num" to JsonPrimitive(it.dropLast(1).toInt())))
            })
        }
        return puzzle(JsonObject(mapOf("cells" to JsonArray(cells))))
    }

    /** The sample's solution as player values: shaded cells, every other cell dotted. */
    private fun solved(name: String): Map<String, Int> {
        val out = HashMap<String, Int>()
        (json("$name.solution.json")["states"] as JsonArray).forEachIndexed { r, row ->
            (row as JsonArray).forEachIndexed { c, x ->
                out["$c,$r"] = if ((x as JsonPrimitive).int == 1) 1 else 2
            }
        }
        return out
    }

    private val samples = listOf("board-yajisan-kazusan-1", "board-yajisan-kazusan-2", "board-yajisan-kazusan-3")

    @Test
    fun registered() {
        assertEquals(YajisanKazusanEngine, PuzzleEngines.forType(75))
    }

    @Test
    fun samplesSolveRoundTripAndBreakNothing() {
        for (name in samples) {
            val p = puzzle(json("$name.canon.json"))
            val values = solved(name)
            assertTrue(name, YajisanKazusanEngine.isComplete(p, values))
            assertEquals(name, emptySet<Pair<Int, Int>>(), YajisanKazusanEngine.brokenCells(YajisanKazusanEngine.parseBoard(p), values))
            assertEquals(name, values, YajisanKazusanEngine.restoreUserValues(p, YajisanKazusanEngine.extractAnswer(p, values)))
            // Without its dots the answer is the saved solution.
            assertEquals(name, json("$name.solution.json")["states"],
                (YajisanKazusanEngine.extractAnswer(p, values)["states"] as JsonArray).let { states ->
                    JsonArray(states.map { row -> JsonArray((row as JsonArray).map { if ((it as JsonPrimitive).int == 2) JsonPrimitive(0) else it }) })
                })
        }
    }

    @Test
    fun oneCellChangedBreaksTheSolution() {
        val name = samples[0]
        val p = puzzle(json("$name.canon.json"))
        val values = solved(name)
        for ((key, v) in values) {
            assertFalse(key, YajisanKazusanEngine.isComplete(p, values + (key to if (v == 1) 2 else 1)))
        }
        assertFalse(YajisanKazusanEngine.isComplete(p, emptyMap()))
    }

    @Test
    fun clueCellsTakeInputAndAShadedClueIsVoid() {
        val p = board("2> . .", ". . .")
        assertEquals(ShadeGroup(listOf(0 to 0)), YajisanKazusanEngine.shadeGroup(p, 0, 0))
        assertFalse(YajisanKazusanEngine.isComplete(p, mapOf("2,0" to 1)))
        assertTrue(YajisanKazusanEngine.isComplete(p, mapOf("2,0" to 1, "0,0" to 1)))
        assertTrue(YajisanKazusanEngine.isComplete(board("1> . .", ". . ."), mapOf("2,0" to 1, "0,0" to 1)))
    }

    @Test
    fun countsToTheEdgeInEachDirection() {
        val shaded = mapOf("1,0" to 1, "3,1" to 1, "1,2" to 1, "3,3" to 1)
        for ((arrow, n) in mapOf('^' to 1, 'v' to 1, '<' to 0, '>' to 1)) {
            val right = (0..2).filter { YajisanKazusanEngine.isComplete(board(". . . .", ". $it$arrow . .", ". . . .", ". . . ."), shaded) }
            assertEquals("$arrow", listOf(n), right)
        }
    }

    @Test
    fun shadedCellsApartAndUnshadedConnected() {
        fun complete(vararg shaded: String) = YajisanKazusanEngine.isComplete(board(". . . ."), shaded.associateWith { 1 })
        assertFalse(complete("2,0", "3,0"))
        assertFalse(complete("2,0"))
        assertTrue(complete("3,0"))
    }

    @Test
    fun brokenCellsMatchTheWeb() {
        fun broken(p: Puzzle, vararg values: Pair<String, Int>) =
            YajisanKazusanEngine.brokenCells(YajisanKazusanEngine.parseBoard(p), mapOf(*values))
        val none = emptySet<Pair<Int, Int>>()
        val empty = board(". . .", ". . .", ". . .")
        assertEquals(setOf(0 to 0, 0 to 1), broken(empty, "0,0" to 1, "1,0" to 1)) // touching
        assertEquals(setOf(0 to 0), broken(empty, "1,0" to 1, "0,1" to 1)) // corner cut off
        val zero = board("0> . .", ". . .")
        assertEquals(none, broken(zero, "2,0" to 1)) // wrong, but it could still be shaded
        assertEquals(setOf(0 to 0), broken(zero, "2,0" to 1, "0,0" to 2))
        assertEquals(setOf(0 to 0), broken(zero, "2,0" to 1, "0,1" to 1))
        assertEquals(none, broken(zero, "2,0" to 1, "0,0" to 1))
        val two = board("2> . .", ". . .")
        assertEquals(none, broken(two, "0,0" to 2))
        assertEquals(setOf(0 to 0), broken(two, "0,0" to 2, "1,0" to 2)) // one cell left for two
        assertEquals(none, broken(two, "1,0" to 2))
    }

    @Test
    fun progressCountsAllCells() {
        val p = board("1> .", ". .")
        assertEquals(0.0, YajisanKazusanEngine.computeProgress(p, emptyMap()), 1e-9)
        assertEquals(75.0, YajisanKazusanEngine.computeProgress(p, mapOf("0,0" to 1, "0,1" to 2, "1,1" to 2)), 1e-9)
    }
}
