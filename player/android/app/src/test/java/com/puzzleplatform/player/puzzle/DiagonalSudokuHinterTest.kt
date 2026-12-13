package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * Parity with the TS engine (player/solver, nextPlacement on type 63): playing the three
 * doc samples (docs/diagonal-sudoku) from empty, by hints alone, gives the same cells,
 * digits and rungs. The fixture (resources/diagonal_sudoku_hints.txt) holds per sample the
 * canon on one line and the TS sequence ("col,row=digit@depth") on the next.
 */
class DiagonalSudokuHinterTest {

    private val fixture = javaClass.classLoader!!.getResource("diagonal_sudoku_hints.txt")!!.readText().lines()

    private fun puzzle(sample: Int) = Puzzle(
        id = "d$sample",
        puzzleType = 63,
        puzzleTypeName = "diagonal-sudoku",
        puzzleTypeJpLabel = "対角線数独",
        difficulty = 2,
        canonRepr = Json.parseToJsonElement(fixture[2 * sample]).jsonObject,
    )

    @Test
    fun `plays every sample from empty to solved exactly like the TS engine`() {
        for (sample in 0..2) {
            val puzzle = puzzle(sample)
            val expected = fixture[2 * sample + 1].split(" ")
            val values = mutableMapOf<String, Int>()
            val seen = mutableListOf<String>()
            while (true) {
                val step = DiagonalSudokuHinter.nextPlacement(puzzle, values) ?: break
                val key = SudokuHinter.cellKey(step.placement!!.cell)
                seen += "$key=${step.placement!!.value}@${step.depth}"
                values[key] = step.placement!!.value
            }
            assertEquals(expected, seen)
            assertEquals(true, DiagonalSudokuEngine.isComplete(puzzle, values))
        }
    }

    @Test
    fun `the diagonals follow the boxes as units`() {
        val geo = DiagonalSudokuHinter.geometry
        assertEquals(29, geo.units.size)
        assertEquals(listOf(0, 10, 20, 30, 40, 50, 60, 70, 80), geo.units[27].toList())
        assertEquals(listOf(8, 16, 24, 32, 40, 48, 56, 64, 72), geo.units[28].toList())
        assertEquals(UnitHinter.Kind.DIAG, geo.kinds[28])
        assertEquals("the anti-diagonal", geo.unitLabel(28))
    }
}
