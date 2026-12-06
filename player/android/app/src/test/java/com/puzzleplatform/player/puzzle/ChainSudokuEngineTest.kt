package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** Engine checks on sample board 1 (Question 29), whose one solution is [SOLUTION]. */
class ChainSudokuEngineTest {

    private val q29 = puzzle(sampleCanon(1))
    private val hints = ChainSudokuEngine.parseHints(q29)

    private fun solvedValues(): Map<String, Int> = buildMap {
        for (r in 0 until 6) for (c in 0 until 6) if (hints[r][c] == 0) put("$c,$r", SOLUTION[r][c])
    }

    @Test
    fun `reads a 6x6 board, not sudoku's default 9x9`() {
        assertEquals(6, ChainSudokuEngine.size(q29))
        assertEquals(6, hints.size)
        assertEquals(listOf(0, 0, 0, 3, 6, 0), hints[0].toList())
    }

    @Test
    fun `every sample has six chains of six`() {
        for (n in 1..4) {
            val chains = ChainSudokuEngine.chains(ChainSudokuEngine.parseLinks(sampleCanon(n)), 6)
            assertEquals(List(6) { 6 }, chains.map { it.cells.size })
            assertEquals((0 until 36).toList(), chains.flatMap { it.cells }.sorted())
        }
        val styles = ChainSudokuEngine.chains(ChainSudokuEngine.parseLinks(sampleCanon(4)), 6).map { it.style }.toSet()
        assertEquals(setOf(1, 2, 3), styles)
    }

    @Test
    fun `the solution completes the board`() {
        val values = solvedValues()
        assertTrue(ChainSudokuEngine.isComplete(q29, values))
        assertTrue(ChainSudokuEngine.findConflicts(q29, values).isEmpty())
        assertEquals(100.0, ChainSudokuEngine.computeProgress(q29, values), 1e-9)
        assertEquals(true, ChainSudokuEngine.matchesSolution(q29, values))
    }

    @Test
    fun `conflicts follow the chains`() {
        // (col 3, row 1) is grey-linked to the given 6 at (col 4, row 0): same chain only.
        assertEquals(setOf("3,1", "4,0"), ChainSudokuEngine.findConflicts(q29, mapOf("3,1" to 6)))
        assertFalse(ChainSudokuEngine.isComplete(q29, solvedValues() + ("0,0" to 5)))
    }

    @Test
    fun `answer and progress follow sudoku on the N x N board, notes included`() {
        val values = mapOf("0,0" to 1, "n:1,0:5" to 1, "n:0,0:2" to 1)
        val answer = ChainSudokuEngine.extractAnswer(q29, values)
        val rows = answer["hints"] as JsonArray
        assertEquals(6, rows.size)
        assertEquals(listOf(1, 0, 0, 3, 6, 0), (rows[0] as JsonArray).map { (it as JsonPrimitive).content.toInt() })
        val notes = (answer["notes"] as JsonArray)[0] as JsonArray
        assertEquals(JsonArray(listOf(JsonPrimitive(5))), notes[1])
        assertEquals(mapOf("0,0" to 1, "n:1,0:5" to 1), ChainSudokuEngine.restoreUserValues(q29, answer))
        val empty = hints.sumOf { row -> row.count { it == 0 } }
        assertEquals(100.0 / empty, ChainSudokuEngine.computeProgress(q29, values), 1e-9)
    }

    @Test
    fun `the engine is registered`() {
        assertEquals(ChainSudokuEngine, PuzzleEngines.forType(53))
    }

    companion object {
        val SOLUTION = listOf(
            intArrayOf(1, 5, 2, 3, 6, 4),
            intArrayOf(4, 6, 3, 5, 2, 1),
            intArrayOf(5, 1, 4, 6, 3, 2),
            intArrayOf(2, 4, 6, 1, 5, 3),
            intArrayOf(6, 3, 1, 2, 4, 5),
            intArrayOf(3, 2, 5, 4, 1, 6),
        )

        fun puzzle(canon: JsonObject, solution: JsonObject? = solutionRepr()) = Puzzle(
            id = "q29",
            puzzleType = 53,
            puzzleTypeName = "chain-sudoku",
            puzzleTypeJpLabel = "数鎖数独",
            difficulty = 2,
            canonRepr = canon,
            solutionRepr = solution,
        )

        private fun solutionRepr(): JsonObject = JsonObject(
            mapOf("hints" to JsonArray(SOLUTION.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })),
        )

        fun sampleCanon(n: Int): JsonObject =
            Json.parseToJsonElement(File("../../../docs/chain-sudoku/chain-sudoku-board-$n.canon.json").readText()).jsonObject
    }
}
