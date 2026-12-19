package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Parity with the TS engine (player/solver, nextPlacement on type 67): playing the four
 * doc samples (docs/diff-1-sudoku) from empty, by hints alone, gives the same cells,
 * digits and rungs. The fixture (resources/diff_one_sudoku_hints.txt) holds per sample
 * the canon on one line and the TS sequence ("col,row=digit@depth") on the next.
 */
class DiffOneSudokuHinterTest {

    private val fixture = javaClass.classLoader!!.getResource("diff_one_sudoku_hints.txt")!!.readText().lines()

    private fun puzzle(sample: Int) = Puzzle(
        id = "d$sample",
        puzzleType = 67,
        puzzleTypeName = "diff-1-sudoku",
        puzzleTypeJpLabel = "一差ナンプレ",
        difficulty = 3,
        canonRepr = Json.parseToJsonElement(fixture[2 * sample]).jsonObject,
    )

    @Test
    fun `plays every sample from empty to solved exactly like the TS engine`() {
        for (sample in 0..3) {
            val puzzle = puzzle(sample)
            val expected = fixture[2 * sample + 1].split(" ")
            val values = mutableMapOf<String, Int>()
            val seen = mutableListOf<String>()
            while (true) {
                val step = DiffOneSudokuHinter.nextPlacement(puzzle, values) ?: break
                val key = SudokuHinter.cellKey(step.placement!!.cell)
                seen += "$key=${step.placement!!.value}@${step.depth}"
                values[key] = step.placement!!.value
            }
            assertEquals("sample ${sample + 1}", expected, seen)
            assertEquals(true, DiffOneSudokuEngine.isComplete(puzzle, values))
        }
    }

    @Test
    fun `filled neighbours bound the candidates across double lines and apart pairs`() {
        val puzzle = puzzle(0)
        val lines = DiffOneSudokuEngine.parseLines(puzzle)
        val geo = DiffOneSudokuHinter.geometry(lines)
        val joined = lines.right.sumOf { it.sum() } + lines.down.sumOf { it.sum() }
        assertEquals(joined, geo.joints.size)
        assertEquals(2 * 9 * 8 - joined, geo.apart.size)
        val values = IntArray(81) { id -> DiffOneSudokuEngine.parseHints(puzzle)[id / 9][id % 9] }
        val board = UnitHinter.Board.build(geo, values)
        // (1,1) has a double line to the given 4 at (2,1): only 3 or 5.
        assertTrue(board.candidates[10].all { it == 3 || it == 5 })
        // (1,0) is beside the given 2 at (0,0) with no line: no 1, 2 or 3.
        assertTrue(board.candidates[1].none { it in 1..3 })
    }
}
