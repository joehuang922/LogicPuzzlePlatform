package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Parity with the TS engine (player/solver, nextPlacement on type 29): playing both doc
 * samples (docs/unequal-sudoku) from empty, by hints alone, gives the same cells, digits
 * and rungs. The fixture (resources/unequal_sudoku_hints.txt) holds per sample the canon
 * on one line and the TS sequence ("col,row=digit@depth") on the next.
 */
class UnequalSudokuHinterTest {

    private val fixture = javaClass.classLoader!!.getResource("unequal_sudoku_hints.txt")!!.readText().lines()

    private fun puzzle(sample: Int) = Puzzle(
        id = "u$sample",
        puzzleType = 29,
        puzzleTypeName = "unequal-sudoku",
        puzzleTypeJpLabel = "不等号ナンプレ",
        difficulty = 3,
        canonRepr = Json.parseToJsonElement(fixture[2 * sample]).jsonObject,
    )

    @Test
    fun `plays every sample from empty to solved exactly like the TS engine`() {
        // 0, 1: the 9x9 boards; 2: the boxless 6x6 mini.
        for (sample in 0..2) {
            val puzzle = puzzle(sample)
            val n = UnequalSudokuEngine.size(puzzle)
            val expected = fixture[2 * sample + 1].split(" ")
            val values = mutableMapOf<String, Int>()
            val seen = mutableListOf<String>()
            while (true) {
                val step = UnequalSudokuHinter.nextPlacement(puzzle, values) ?: break
                val key = SudokuHinter.cellKey(step.placement!!.cell, n)
                seen += "$key=${step.placement!!.value}@${step.depth}"
                values[key] = step.placement!!.value
            }
            assertEquals(expected, seen)
            assertEquals(true, UnequalSudokuEngine.isComplete(puzzle, values))
        }
    }

    @Test
    fun `a filled neighbour across a sign bounds the candidates`() {
        val geo = UnequalSudokuHinter.geometry(UnequalSudokuEngine.parseSigns(puzzle(0)))
        assertTrue(geo.less.isNotEmpty())
        // (0,2) is a given 6 and right[0][1] = 1, so (0,1) < 6.
        val board = UnitHinter.Board.build(geo, IntArray(81) { if (it == 2) 6 else 0 })
        assertTrue(board.candidates[1].all { it < 6 })
    }

    @Test
    fun `a full board has no hint`() {
        val puzzle = puzzle(0)
        val values = mutableMapOf<String, Int>()
        while (true) {
            val step = UnequalSudokuHinter.nextPlacement(puzzle, values) ?: break
            values[SudokuHinter.cellKey(step.placement!!.cell)] = step.placement!!.value
        }
        assertNull(UnequalSudokuHinter.nextHint(puzzle, values))
    }
}
