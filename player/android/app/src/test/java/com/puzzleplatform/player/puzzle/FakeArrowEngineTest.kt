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

class FakeArrowEngineTest {

    // Unit tests run from the app module directory.
    private fun json(path: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/fake-arrow/$path").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 61,
        puzzleTypeName = "fake-arrow",
        puzzleTypeJpLabel = "フェイクアロー",
        difficulty = 1,
        canonRepr = canon,
    )

    private fun grid(el: Any?): List<List<Int>> =
        (el as JsonArray).map { row -> (row as JsonArray).map { (it as JsonPrimitive).int } }

    /** A sample's solution as userValues: loop segments, fakes as shaded marks. */
    private fun solved(name: String): Map<String, Int> {
        val sol = json("$name.solution.json")
        val edges = sol["edges"] as JsonObject
        val out = HashMap<String, Int>()
        for ((kind, g) in listOf("h" to edges["h"], "v" to edges["v"])) {
            grid(g).forEachIndexed { r, row -> row.forEachIndexed { c, x -> if (x == 1) out["$kind:$r,$c"] = 1 } }
        }
        grid(sol["fakes"]).forEachIndexed { r, row -> row.forEachIndexed { c, x -> if (x == 1) out["m:$r,$c"] = 1 } }
        return out
    }

    private val samples = listOf("rule") + (1..5).map { "board-fake-arrow-$it" }
    private val rule = puzzle(json("rule.canon.json"))

    @Test
    fun registered() {
        assertEquals(FakeArrowEngine, PuzzleEngines.forType(61))
    }

    @Test
    fun everySampleSolutionCompletes() {
        for (name in samples) {
            assertTrue(name, FakeArrowEngine.isComplete(puzzle(json("$name.canon.json")), solved(name)))
        }
    }

    @Test
    fun wrongPaintingOrOpenLoopIsNotComplete() {
        val values = solved("rule")
        assertFalse(FakeArrowEngine.isComplete(rule, values - "m:1,1")) // a room without its fake
        assertFalse(FakeArrowEngine.isComplete(rule, values - "m:1,1" + ("m:1,0" to 1))) // a true arrow painted
        assertFalse(FakeArrowEngine.isComplete(rule, values - "h:0,0")) // open loop
        assertTrue(FakeArrowEngine.isComplete(rule, values + ("m:0,1" to 2))) // a • is only an aid
    }

    @Test
    fun extractAndRestore() {
        val values = solved("rule") + ("m:0,0" to 1) + ("m:0,1" to 2)
        val answer = FakeArrowEngine.extractAnswer(rule, values)
        val sol = json("rule.solution.json")
        assertEquals(sol["edges"], answer["edges"])
        assertEquals(sol["fakes"], answer["fakes"])
        val marks = grid(answer["marks"])
        assertEquals(1, marks[0][0])
        assertEquals(2, marks[0][1])
        assertEquals(0, marks[1][1]) // a fake isn't an aid mark
        assertEquals(values, FakeArrowEngine.restoreUserValues(rule, answer))
    }

    @Test
    fun progressCountsDecidedCells() {
        assertEquals(0.0, FakeArrowEngine.computeProgress(rule, emptyMap()), 1e-9)
        // The loop touches 12 of 16 cells, plus two fakes off it.
        assertEquals(14.0 / 16 * 100, FakeArrowEngine.computeProgress(rule, solved("rule")), 1e-9)
    }

    @Test
    fun brokenCluesMatchTheWeb() {
        val board = FakeArrowEngine.parseBoard(rule)
        var b = FakeArrowEngine.brokenClues(board, mapOf("m:1,0" to 1, "m:1,1" to 1))
        assertTrue(b.arrows.containsAll(listOf(1 to 0, 1 to 1)))
        b = FakeArrowEngine.brokenClues(board, mapOf("m:1,0" to 2, "m:1,1" to 2))
        assertTrue(b.arrows.contains(1 to 0))
        b = FakeArrowEngine.brokenClues(board, mapOf("m:1,0" to 2, "h:1,0" to 1))
        assertTrue(b.arrows.contains(1 to 0))
        b = FakeArrowEngine.brokenClues(board, solved("rule") + ("h:1,0" to 1))
        assertTrue(b.segments.contains("h:1,0"))
        b = FakeArrowEngine.brokenClues(board, solved("rule"))
        assertTrue(b.arrows.isEmpty() && b.segments.isEmpty())
    }

    @Test
    fun tapCyclesThroughTheSharedCycle() {
        assertEquals(mapOf("m:1,0" to 1), ShadeCycle.tap(FakeArrowEngine, rule, emptyMap(), 0, 1))
        assertEquals(mapOf("m:1,0" to 2), ShadeCycle.tap(FakeArrowEngine, rule, mapOf("m:1,0" to 1), 0, 1))
        assertEquals(mapOf("m:1,0" to 0), ShadeCycle.tap(FakeArrowEngine, rule, mapOf("m:1,0" to 2), 0, 1))
    }
}
