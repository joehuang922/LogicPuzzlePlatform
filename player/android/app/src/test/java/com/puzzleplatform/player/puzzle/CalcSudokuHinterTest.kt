package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Parity with the TS engine (player/solver, nextPlacement on type 66): playing both doc
 * samples (docs/calc-sudoku) from empty, by hints alone, gives the same cells, digits
 * and rungs. The fixture (resources/calc_sudoku_hints.txt) holds per sample the canon on
 * one line and the TS sequence ("col,row=digit@depth") on the next.
 */
class CalcSudokuHinterTest {

    private val fixture = javaClass.classLoader!!.getResource("calc_sudoku_hints.txt")!!.readText().lines()

    private fun puzzle(sample: Int) = Puzzle(
        id = "c$sample",
        puzzleType = 66,
        puzzleTypeName = "calc-sudoku",
        puzzleTypeJpLabel = "演算ナンプレ",
        difficulty = 2,
        canonRepr = Json.parseToJsonElement(fixture[2 * sample]).jsonObject,
    )

    @Test
    fun `plays every sample from empty to solved exactly like the TS engine`() {
        for (sample in 0..1) {
            val puzzle = puzzle(sample)
            val n = CalcSudokuEngine.size(puzzle)
            val expected = fixture[2 * sample + 1].split(" ")
            val values = mutableMapOf<String, Int>()
            val seen = mutableListOf<String>()
            while (true) {
                val step = CalcSudokuHinter.nextPlacement(puzzle, values) ?: break
                val key = SudokuHinter.cellKey(step.placement!!.cell, n)
                seen += "$key=${step.placement!!.value}@${step.depth}"
                values[key] = step.placement!!.value
            }
            assertEquals(expected, seen)
            assertEquals(true, CalcSudokuEngine.isComplete(puzzle, values))
        }
    }

    @Test
    fun `filled neighbours bound the candidates across sums and differences`() {
        // A boxless 4x4 with a sum 7 between (0,0) and (1,0), and a difference 3 between
        // (3,0) and (3,1). Given 3 at (0,0) leaves (1,0) only 4; given 1 at (3,0) leaves (3,1) only 4.
        val signs = UnequalSudokuEngine.Signs(right = Array(4) { IntArray(3) }, down = Array(3) { IntArray(4) })
        val nums = UnequalSudokuEngine.Signs(
            right = Array(4) { r -> IntArray(3) { c -> if (r == 0 && c == 0) 7 else 0 } },
            down = Array(3) { r -> IntArray(4) { c -> if (r == 0 && c == 3) -3 else 0 } },
        )
        val geo = CalcSudokuHinter.geometry(signs, nums, SudokuEngine.Dims.boxless(4))
        val board = UnitHinter.Board.build(geo, IntArray(16).also { it[0] = 3; it[3] = 1 })
        assertEquals(listOf(4), board.candidates[1].toList())
        assertEquals(listOf(4), board.candidates[7].toList())
        // An empty pair: the arithmetic rung has something to say.
        assertTrue(UnitHinter.nextHint(UnitHinter.Board.build(geo, IntArray(16))) != null)
    }

    @Test
    fun `relationKeep matches the TS masks for sums and differences`() {
        fun bits(vararg d: Int) = d.fold(0) { m, v -> m or (1 shl v) }
        val all = bits(1, 2, 3, 4, 5, 6, 7, 8, 9)
        assertEquals(bits(7, 6), UnitHinter.relationKeep(bits(3, 4), UnitHinter.RelationKind.SUM, 10) and all)
        assertEquals(bits(1, 5), UnitHinter.relationKeep(bits(3), UnitHinter.RelationKind.DIFF, 2) and all)
        assertEquals(bits(4, 8, 2), UnitHinter.relationKeep(bits(1, 5), UnitHinter.RelationKind.DIFF, 3) and all)
    }

    @Test
    fun `a full board has no hint`() {
        val puzzle = puzzle(0)
        val values = buildMap {
            for (r in 0 until 9) for (c in 0 until 9) put("$c,$r", CalcSudokuEngineTest.SOLUTION[r][c])
        }
        assertNull(CalcSudokuHinter.nextHint(puzzle, values))
    }
}
