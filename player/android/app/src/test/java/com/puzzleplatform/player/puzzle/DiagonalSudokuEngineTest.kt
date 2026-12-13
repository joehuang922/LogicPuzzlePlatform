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

/** Engine checks on sample board 1 (Question 250), whose one solution is [SOLUTION]. */
class DiagonalSudokuEngineTest {

    private val q250 = puzzle(sampleCanon(1))
    private val hints = DiagonalSudokuEngine.parseHints(q250)

    /** The player's entries that complete [SOLUTION] around the givens. */
    private fun solvedValues(): Map<String, Int> = buildMap {
        for (r in 0 until 9) for (c in 0 until 9) if (hints[r][c] == 0) put("$c,$r", SOLUTION[r][c])
    }

    @Test
    fun `the solution completes the board`() {
        val values = solvedValues()
        assertTrue(DiagonalSudokuEngine.isComplete(q250, values))
        assertTrue(DiagonalSudokuEngine.findConflicts(q250, values).isEmpty())
        assertEquals(100.0, DiagonalSudokuEngine.computeProgress(q250, values), 1e-9)
    }

    @Test
    fun `the diagonals are units`() {
        assertEquals(29, DiagonalSudokuEngine.units.size)
        // (0,0) and (8,8) share only the main diagonal.
        assertEquals(setOf("0,0", "8,8"), DiagonalSudokuEngine.findConflicts(q250, mapOf("0,0" to 3, "8,8" to 3)))
        // The same digit off the diagonal is no conflict.
        assertTrue(DiagonalSudokuEngine.findConflicts(q250, mapOf("1,0" to 3, "8,8" to 3)).isEmpty())
        // The anti-diagonal: (col 8, row 0) and (col 0, row 8).
        assertEquals(setOf("8,0", "0,8"), DiagonalSudokuEngine.findConflicts(q250, mapOf("8,0" to 4, "0,8" to 4)))
    }

    @Test
    fun `a grid that is a sudoku but breaks a diagonal is not complete`() {
        // Swap two columns of the solution inside one band of boxes: rows, columns and
        // boxes still hold 1-9, but the diagonals change.
        val swapped = SOLUTION.map { row -> row.copyOf().also { val t = it[0]; it[0] = it[1]; it[1] = t } }
        val values = buildMap { for (r in 0 until 9) for (c in 0 until 9) put("$c,$r", swapped[r][c]) }
        val blank = puzzle(JsonObject(mapOf("hints" to JsonArray(List(9) { JsonArray(List(9) { JsonPrimitive(0) }) }))))
        assertTrue(SudokuEngine.findConflicts(blank, values).isEmpty())
        assertFalse(DiagonalSudokuEngine.isComplete(blank, values))
        assertFalse(DiagonalSudokuEngine.isComplete(q250, solvedValues() + ("0,0" to 4)))
    }

    @Test
    fun `answer and progress follow sudoku, notes included`() {
        val values = mapOf("0,0" to 3, "n:1,0:9" to 1, "n:0,0:4" to 1)
        val answer = DiagonalSudokuEngine.extractAnswer(q250, values)
        val row0 = (answer["hints"] as JsonArray)[0] as JsonArray
        assertEquals(listOf(3, 0, 0, 0, 0, 7), row0.take(6).map { (it as JsonPrimitive).content.toInt() })
        val notes = ((answer["notes"] as JsonArray)[0] as JsonArray)
        assertEquals(JsonArray(listOf(JsonPrimitive(9))), notes[1])
        assertEquals(JsonArray(emptyList()), notes[0])
        assertEquals(mapOf("0,0" to 3, "n:1,0:9" to 1), DiagonalSudokuEngine.restoreUserValues(q250, answer))
        val empty = hints.sumOf { row -> row.count { it == 0 } }
        assertEquals(100.0 / empty, DiagonalSudokuEngine.computeProgress(q250, values), 1e-9)
    }

    @Test
    fun `the engine is registered`() {
        assertEquals(DiagonalSudokuEngine, PuzzleEngines.forType(63))
    }

    companion object {
        val SOLUTION = listOf(
            intArrayOf(3, 9, 4, 6, 1, 7, 2, 5, 8),
            intArrayOf(8, 7, 6, 5, 4, 2, 1, 9, 3),
            intArrayOf(5, 2, 1, 3, 8, 9, 7, 6, 4),
            intArrayOf(7, 1, 8, 2, 9, 6, 3, 4, 5),
            intArrayOf(4, 3, 2, 7, 5, 8, 9, 1, 6),
            intArrayOf(6, 5, 9, 1, 3, 4, 8, 2, 7),
            intArrayOf(9, 8, 3, 4, 2, 5, 6, 7, 1),
            intArrayOf(1, 4, 7, 9, 6, 3, 5, 8, 2),
            intArrayOf(2, 6, 5, 8, 7, 1, 4, 3, 9),
        )

        fun puzzle(canon: JsonObject) = Puzzle(
            id = "q250",
            puzzleType = 63,
            puzzleTypeName = "diagonal-sudoku",
            puzzleTypeJpLabel = "対角線数独",
            difficulty = 2,
            canonRepr = canon,
        )

        fun sampleCanon(n: Int): JsonObject =
            Json.parseToJsonElement(File("../../../docs/diagonal-sudoku/diagonal-sudoku-board-$n.canon.json").readText()).jsonObject
    }
}
