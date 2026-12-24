package com.puzzleplatform.player.puzzle

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * Parity with the TS engine (player/solver, nextPlacement on type 72): playing the three
 * doc samples (docs/arrow-sudoku) from empty, by hints alone, gives the same cells, digits
 * and rungs. The fixture (resources/arrow_sudoku_hints.txt) holds per sample the canon on
 * one line and the TS sequence ("col,row=digit@depth") on the next.
 */
class ArrowSudokuHinterTest {

    private val fixture = javaClass.classLoader!!.getResource("arrow_sudoku_hints.txt")!!.readText().lines()

    @Test
    fun `plays every sample from empty to solved exactly like the TS engine`() {
        for (sample in 0..2) {
            val puzzle = ArrowSudokuEngineTest.puzzle(Json.parseToJsonElement(fixture[2 * sample]).jsonObject)
            val expected = fixture[2 * sample + 1].split(" ")
            val values = mutableMapOf<String, Int>()
            val seen = mutableListOf<String>()
            while (true) {
                val step = ArrowSudokuHinter.nextPlacement(puzzle, values) ?: break
                val key = SudokuHinter.cellKey(step.placement!!.cell)
                seen += "$key=${step.placement!!.value}@${step.depth}"
                values[key] = step.placement!!.value
            }
            assertEquals("sample ${sample + 1}", expected, seen)
            assertEquals(true, ArrowSudokuEngine.isComplete(puzzle, values))
        }
    }

    @Test
    fun `arrow support ties the circle to the sum of the rest`() {
        val geo = SudokuHinter.GEOMETRY
        fun mask(vararg digits: Int) = digits.fold(0) { m, d -> m or (1 shl d) }
        val all = mask(1, 2, 3, 4, 5, 6, 7, 8, 9)
        // Circle R1C1, then two cells of row 1: different digits, so at least 1 + 2 = 3.
        val row = geo.withArrows(listOf(listOf(0, 1, 2))).cages[0]
        assertArrayEquals(
            intArrayOf(all and mask(1, 2).inv(), all and mask(9).inv(), all and mask(9).inv()),
            UnitHinter.cageSupport(row, IntArray(81) { all }),
        )
        // Cells sharing no unit may repeat: 1 + 1 = 2. The circle comes first, not lowest.
        val apart = geo.withArrows(listOf(listOf(40, 30, 20))).cages[0]
        assertArrayEquals(intArrayOf(40, 30, 20), apart.cells)
        val dom = IntArray(81) { all }.also { it[40] = mask(2) }
        assertArrayEquals(intArrayOf(mask(2), mask(1), mask(1)), UnitHinter.cageSupport(apart, dom))
        // The circle can't be 1.
        assertNull(UnitHinter.cageSupport(apart, dom.also { it[40] = mask(1) }))
    }
}
