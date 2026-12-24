package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** Engine checks on the three sample boards and their one solution each. */
class ArrowSudokuEngineTest {

    private val board = puzzle(sampleCanon(1))
    private val hints = ArrowSudokuEngine.parseHints(board)

    /** The player's entries that complete sample [n] around its givens. */
    private fun solvedValues(n: Int): Map<String, Int> = buildMap {
        val given = ArrowSudokuEngine.parseHints(puzzle(sampleCanon(n)))
        val solution = sampleSolution(n)
        for (r in 0 until 9) for (c in 0 until 9) if (given[r][c] == 0) put("$c,$r", solution[r][c])
    }

    private fun broken(digits: Map<Pair<Int, Int>, Int>): Pair<Set<String>, Set<Int>> {
        val grid = Array(9) { r -> IntArray(9) { c -> digits[r to c] ?: 0 } }
        return ArrowSudokuEngine.brokenArrows(listOf(listOf(0 to 0, 1 to 1, 1 to 2)), grid)
    }

    @Test
    fun `arrows run from the circle to the head`() {
        assertEquals(
            listOf(
                listOf(3 to 6, 3 to 7, 3 to 8, 4 to 8), // (row, col)
                listOf(7 to 4, 7 to 3, 8 to 2),
            ),
            ArrowSudokuEngine.parseArrows(sampleCanon(1)),
        )
    }

    @Test
    fun `each sample's solution completes its board`() {
        for (n in 1..3) {
            val puzzle = puzzle(sampleCanon(n))
            assertTrue(ArrowSudokuEngine.isComplete(puzzle, solvedValues(n)))
            assertEquals(100.0, ArrowSudokuEngine.computeProgress(puzzle, solvedValues(n)), 1e-9)
        }
    }

    @Test
    fun `an arrow breaks once its sum can't work out`() {
        val ok = emptySet<String>() to emptySet<Int>()
        // Circle filled: 3 + 1 at least fits 4, 4 + 1 at least doesn't.
        assertEquals(ok, broken(mapOf((0 to 0) to 4, (1 to 1) to 3)))
        assertEquals(setOf("0,0", "1,1") to setOf(0), broken(mapOf((0 to 0) to 4, (1 to 1) to 4)))
        // Full: must match exactly.
        assertEquals(ok, broken(mapOf((0 to 0) to 5, (1 to 1) to 3, (1 to 2) to 2)))
        assertEquals(setOf(0), broken(mapOf((0 to 0) to 6, (1 to 1) to 3, (1 to 2) to 2)).second)
        // Circle empty: the sum must stay within 9.
        assertEquals(ok, broken(mapOf((1 to 1) to 8)))
        assertEquals(setOf("1,1") to setOf(0), broken(mapOf((1 to 1) to 9)))
        assertEquals(setOf("1,1", "2,1") to setOf(0), broken(mapOf((1 to 1) to 7, (1 to 2) to 3)))
    }

    @Test
    fun `a sudoku solution that misses an arrow isn't complete`() {
        // The solution fits any arrow drawn over it only where the digits add up.
        val canon = sampleCanon(1)
        val wrong = puzzle(JsonObject(canon + ("arrows" to Json.parseToJsonElement("[[[0,0],[0,1]]]"))))
        assertFalse(ArrowSudokuEngine.isComplete(wrong, solvedValues(1)))
        assertEquals(setOf("0,0", "1,0"), ArrowSudokuEngine.findConflicts(wrong, solvedValues(1)))
    }

    @Test
    fun `answer and progress follow sudoku`() {
        val answer = ArrowSudokuEngine.extractAnswer(board, mapOf("0,0" to 1))
        val row0 = (answer["hints"] as JsonArray)[0] as JsonArray
        assertEquals(listOf(1, 0, 0, 9), row0.take(4).map { it.jsonPrimitive.int })
        val empty = hints.sumOf { row -> row.count { it == 0 } }
        assertEquals(100.0 / empty, ArrowSudokuEngine.computeProgress(board, mapOf("0,0" to 1)), 1e-9)
    }

    @Test
    fun `the engine is registered`() {
        assertEquals(ArrowSudokuEngine, PuzzleEngines.forType(72))
    }

    companion object {
        fun puzzle(canon: JsonObject) = Puzzle(
            id = "arrow",
            puzzleType = 72,
            puzzleTypeName = "arrow-sudoku",
            puzzleTypeJpLabel = "アローナンプレ",
            difficulty = 2,
            canonRepr = canon,
        )

        private fun doc(name: String) = File("../../../docs/arrow-sudoku/$name").readText()

        fun sampleCanon(n: Int): JsonObject =
            Json.parseToJsonElement(doc("arrow-sudoku-board-$n.canon.json")).jsonObject

        fun sampleSolution(n: Int): List<List<Int>> =
            (Json.parseToJsonElement(doc("arrow-sudoku-board-$n.solution.json")).jsonObject["hints"] as JsonArray)
                .map { row -> (row as JsonArray).map { it.jsonPrimitive.int } }
    }
}
