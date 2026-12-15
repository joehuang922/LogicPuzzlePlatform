package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** Engine checks on sample board 1 (Question 179) and its one solution. */
class FramedSudokuEngineTest {

    private val q179 = puzzle(sampleCanon(1))
    private val hints = FramedSudokuEngine.parseHints(q179)
    private val solution = sampleSolution(1)

    /** The player's entries that complete the solution around the givens. */
    private fun solvedValues(): Map<String, Int> = buildMap {
        for (r in 0 until 9) for (c in 0 until 9) if (hints[r][c] == 0) put("$c,$r", solution[r][c])
    }

    @Test
    fun `every sample's cages carry sums adding up to 405`() {
        for (n in 1..7) {
            val cages = FramedSudokuEngine.cages(sampleCanon(n))
            assertTrue(cages.all { it.sum > 0 })
            assertEquals(405, cages.sumOf { it.sum })
            assertEquals(81, cages.sumOf { it.cells.size })
        }
        val first = FramedSudokuEngine.cages(sampleCanon(1)).first()
        assertEquals(listOf(0 to 0, 0 to 1), first.cells) // (row, col)
        assertEquals(12, first.sum)
    }

    @Test
    fun `the solution completes the board`() {
        val values = solvedValues()
        assertTrue(FramedSudokuEngine.isComplete(q179, values))
        assertTrue(FramedSudokuEngine.findConflicts(q179, values).isEmpty())
        assertEquals(100.0, FramedSudokuEngine.computeProgress(q179, values), 1e-9)
    }

    @Test
    fun `a cage that misses or overshoots its sum conflicts`() {
        // The 12-cage (row 0, cols 0-1) holds the given 8: a 5 beside it overshoots 12.
        assertEquals(setOf("0,0", "1,0"), FramedSudokuEngine.findConflicts(q179, mapOf("1,0" to 5)))
        assertEquals(setOf("0,0"), FramedSudokuEngine.brokenHeads(q179, mapOf("1,0" to 5)))
        assertTrue(FramedSudokuEngine.findConflicts(q179, mapOf("1,0" to 4)).isEmpty())
        // A 3 there instead fills the cage short of 12: never complete.
        assertFalse(FramedSudokuEngine.isComplete(q179, solvedValues() + ("1,0" to 3)))
        assertTrue("1,0" in FramedSudokuEngine.findConflicts(q179, mapOf("1,0" to 3)))
    }

    @Test
    fun `answer and progress follow sudoku`() {
        val answer = FramedSudokuEngine.extractAnswer(q179, mapOf("1,0" to 5))
        val row0 = (answer["hints"] as JsonArray)[0] as JsonArray
        assertEquals(listOf(8, 5), row0.take(2).map { it.jsonPrimitive.int })
        val empty = hints.sumOf { row -> row.count { it == 0 } }
        assertEquals(100.0 / empty, FramedSudokuEngine.computeProgress(q179, mapOf("1,0" to 5)), 1e-9)
    }

    @Test
    fun `the engine is registered`() {
        assertEquals(FramedSudokuEngine, PuzzleEngines.forType(65))
    }

    companion object {
        fun puzzle(canon: JsonObject) = Puzzle(
            id = "q179",
            puzzleType = 65,
            puzzleTypeName = "framed-sudoku",
            puzzleTypeJpLabel = "フレーム数独",
            difficulty = 2,
            canonRepr = canon,
        )

        private fun doc(name: String) = File("../../../docs/framed-sudoku/$name").readText()

        fun sampleCanon(n: Int): JsonObject =
            Json.parseToJsonElement(doc("framed-sudoku-board-$n.canon.json")).jsonObject

        fun sampleSolution(n: Int): List<List<Int>> =
            (Json.parseToJsonElement(doc("framed-sudoku-board-$n.solution.json")).jsonObject["hints"] as JsonArray)
                .map { row -> (row as JsonArray).map { it.jsonPrimitive.int } }
    }
}
