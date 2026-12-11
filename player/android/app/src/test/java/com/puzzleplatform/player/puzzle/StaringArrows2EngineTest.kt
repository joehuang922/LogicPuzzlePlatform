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

class StaringArrows2EngineTest {

    // Unit tests run from the app module directory.
    private fun json(path: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/staring-arrows-2/$path").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 60,
        puzzleTypeName = "staring-arrows-2",
        puzzleTypeJpLabel = "見つめあう矢印2",
        difficulty = 1,
        canonRepr = canon,
    )

    private val samples = listOf("rule", "board-staring-arrows-2-1", "board-staring-arrows-2-2", "board-staring-arrows-2-3")

    /** The sample's solution arrows as player values. */
    private fun solved(name: String): Map<String, Int> {
        val out = LinkedHashMap<String, Int>()
        (json("$name.solution.json")["arrows"] as JsonArray).forEachIndexed { r, row ->
            (row as JsonArray).forEachIndexed { c, x ->
                val s = (x as JsonPrimitive).int
                if (s != 0) out["$r,$c"] = s
            }
        }
        return out
    }

    private val rule get() = puzzle(json("rule.canon.json"))

    @Test
    fun everySampleSolutionCompletes() {
        for (name in samples) {
            val p = puzzle(json("$name.canon.json"))
            val values = solved(name)
            assertTrue(name, StaringArrows2Engine.isComplete(p, values))
            val board = StaringArrows2Engine.parseBoard(p)
            assertEquals(name, emptySet<String>(), StaringArrows2Engine.errors(board, StaringArrows2Engine.grid(board, values)).arrows)
            assertFalse(name, StaringArrows2Engine.isComplete(p, emptyMap()))
        }
    }

    @Test
    fun extractsAndRestoresTheAnswer() {
        val values = solved("rule") + ("2,2" to StaringArrows2Engine.DOT) + ("0,1" to StaringArrows2Engine.UP)
        val answer = StaringArrows2Engine.extractAnswer(rule, values)
        val arrows = (answer["arrows"] as JsonArray).map { row -> (row as JsonArray).map { (it as JsonPrimitive).int } }
        assertEquals(listOf(3, 0, 3, 0), arrows[0]) // the black (0,1) keeps no input
        assertEquals(listOf(0, 0, 5, 0), arrows[2])
        assertEquals(values - "0,1", StaringArrows2Engine.restoreUserValues(rule, answer))
    }

    @Test
    fun progressCountsCellsCoveredByValidPairs() {
        // 10 of 13 white cells lie on a pair, as on web.
        assertEquals(77.0, StaringArrows2Engine.computeProgress(rule, solved("rule")), 0.0)
        assertEquals(0.0, StaringArrows2Engine.computeProgress(rule, emptyMap()), 0.0)
        // One pair: column 0, four cells.
        assertEquals(31.0, StaringArrows2Engine.computeProgress(rule, mapOf("0,0" to 3, "3,0" to 1)), 0.0)
    }

    @Test
    fun rejectsNeighboursAndMarksDefiniteErrors() {
        val board = StaringArrows2Engine.parseBoard(rule)
        // A facing pair with no cell between.
        val adj = solved("rule") - "1,1" + ("1,2" to StaringArrows2Engine.RIGHT)
        assertFalse(StaringArrows2Engine.isComplete(rule, adj))
        assertTrue("1,2" in StaringArrows2Engine.errors(board, StaringArrows2Engine.grid(board, adj)).arrows)
        // Only dots ahead: no partner possible.
        val small = StaringArrows2Engine.Board(listOf(listOf(-1, -1, -1, -1), listOf(1, -1, -1, -1)))
        fun errs(v: Map<String, Int>) = StaringArrows2Engine.errors(small, StaringArrows2Engine.grid(small, v))
        assertTrue(errs(mapOf("0,0" to 2)).arrows.isEmpty())
        assertEquals(setOf("0,0"), errs(mapOf("0,0" to 2, "0,2" to 5, "0,3" to 5)).arrows)
        assertEquals(setOf("1,0"), errs(mapOf("0,0" to 3, "1,1" to 4)).clues)
        assertEquals(setOf("1,0"), errs(mapOf("0,0" to 5, "1,1" to 5)).clues)
        assertEquals(setOf("0,0", "0,2"), errs(mapOf("0,0" to 5, "0,1" to 3, "1,1" to 1, "0,2" to 5)).dots)
        assertTrue(errs(mapOf("0,0" to 5, "1,1" to 2, "0,3" to 5)).dots.isEmpty())
    }

    @Test
    fun dragAndTapInput() {
        val board = StaringArrows2Engine.parseBoard(rule)
        assertEquals(mapOf("0,0" to 3, "3,0" to 1), StaringArrows2Engine.dragChanges(board, 0 to 0, 3 to 0))
        assertEquals(mapOf("1,1" to 2), StaringArrows2Engine.dragChanges(board, 1 to 1, 1 to 2))
        assertNull(StaringArrows2Engine.dragChanges(board, 1 to 3, 0 to 3)) // the end is black
        assertNull(StaringArrows2Engine.dragChanges(board, 1 to 1, 1 to 1))
        assertEquals(1 to 3, StaringArrows2Engine.dragTarget(1 to 1, 2 to 3))
        assertEquals(3 to 1, StaringArrows2Engine.dragTarget(1 to 1, 3 to 2))
        assertEquals(StaringArrows2Engine.DOT, StaringArrows2Engine.tapValue(0))
        assertEquals(0, StaringArrows2Engine.tapValue(StaringArrows2Engine.DOT))
        assertEquals(0, StaringArrows2Engine.tapValue(StaringArrows2Engine.LEFT))
    }

    @Test
    fun registeredWithNoThumbnail() {
        assertEquals(StaringArrows2Engine, PuzzleEngines.forType(60))
        assertNull(StaringArrows2Engine.renderThumbnail(rule, JsonObject(emptyMap())))
    }
}
