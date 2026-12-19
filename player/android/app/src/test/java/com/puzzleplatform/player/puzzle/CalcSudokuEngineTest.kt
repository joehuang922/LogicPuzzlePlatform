package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** Engine checks on sample board 1 (docs/calc-sudoku), whose one solution is [SOLUTION]. */
class CalcSudokuEngineTest {

    private val puzzle = Puzzle(
        id = "q68",
        puzzleType = 66,
        puzzleTypeName = "calc-sudoku",
        puzzleTypeJpLabel = "演算ナンプレ",
        difficulty = 3,
        canonRepr = sampleCanon(1),
    )
    private val hints = CalcSudokuEngine.parseHints(puzzle)

    private fun solvedValues(): Map<String, Int> = buildMap {
        for (r in 0 until 9) for (c in 0 until 9) if (hints[r][c] == 0) put("$c,$r", SOLUTION[r][c])
    }

    @Test
    fun `the solution completes the board`() {
        val values = solvedValues()
        assertTrue(CalcSudokuEngine.isComplete(puzzle, values))
        assertTrue(CalcSudokuEngine.findConflicts(puzzle, values).isEmpty())
        assertTrue(CalcSudokuEngine.findBrokenClues(puzzle, values).isEmpty())
        assertEquals(100.0, CalcSudokuEngine.computeProgress(puzzle, values), 1e-9)
    }

    @Test
    fun `a broken sum marks the clue and both its cells`() {
        // right_num[0][7] is 16: (7,0) + (8,0) = 16.
        assertTrue(CalcSudokuEngine.findBrokenClues(puzzle, mapOf("7,0" to 7, "8,0" to 9)).isEmpty())
        val values = mapOf("7,0" to 7, "8,0" to 8)
        assertEquals(setOf(Gap(true, 0, 7)), CalcSudokuEngine.findBrokenClues(puzzle, values))
        assertEquals(setOf("7,0", "8,0"), CalcSudokuEngine.findConflicts(puzzle, values))
    }

    @Test
    fun `a difference holds in either order`() {
        // down_num[0][6] is -2: |(6,0) - (6,1)| = 2.
        assertTrue(CalcSudokuEngine.findBrokenClues(puzzle, mapOf("6,0" to 2, "6,1" to 4)).isEmpty())
        assertTrue(CalcSudokuEngine.findBrokenClues(puzzle, mapOf("6,0" to 6, "6,1" to 4)).isEmpty())
        assertEquals(setOf(Gap(false, 0, 6)), CalcSudokuEngine.findBrokenClues(puzzle, mapOf("6,0" to 5, "6,1" to 4)))
    }

    @Test
    fun `signs still bind and unclued neighbours are free`() {
        // right[0][2] is ">": (2,0) larger than (3,0).
        assertEquals(setOf(Gap(true, 0, 2)), CalcSudokuEngine.findBrokenClues(puzzle, mapOf("2,0" to 1, "3,0" to 8)))
        // (0,0)-(1,0) has no clue: consecutive digits are fine.
        assertTrue(CalcSudokuEngine.findBrokenClues(puzzle, mapOf("0,0" to 5, "1,0" to 4)).isEmpty())
        assertTrue(CalcSudokuEngine.calcHolds(0, 0, 3, 4))
        assertFalse(CalcSudokuEngine.calcHolds(0, 5, 3, 3)) // 3 + 3 is 6, not 5
        assertTrue(CalcSudokuEngine.calcHolds(0, -3, 2, 5))
    }

    @Test
    fun `answers round-trip`() {
        val values = solvedValues()
        val answer = CalcSudokuEngine.extractAnswer(puzzle, values)
        assertEquals(values, CalcSudokuEngine.restoreUserValues(puzzle, answer))
        assertFalse(CalcSudokuEngine.isComplete(puzzle, values - "0,0"))
    }

    companion object {
        val SOLUTION: List<List<Int>> = listOf(
            "548136279", "361927458", "279584136", "196375824", "435862791",
            "782491365", "813259647", "654713982", "927648513",
        ).map { row -> row.map { it - '0' } }

        fun sampleCanon(n: Int): JsonObject =
            Json.parseToJsonElement(File("../../../docs/calc-sudoku/calc-sudoku-board-$n.canon.json").readText()).jsonObject
    }
}
