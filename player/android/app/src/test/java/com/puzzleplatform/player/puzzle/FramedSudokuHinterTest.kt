package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * Parity with the TS engine (player/solver, nextPlacement on type 65): playing the seven
 * doc samples (docs/framed-sudoku) from empty, by hints alone, gives the same cells,
 * digits and rungs. The fixture (resources/framed_sudoku_hints.txt) holds per sample the
 * canon on one line and the TS sequence ("col,row=digit@depth") on the next.
 */
class FramedSudokuHinterTest {

    private val fixture = javaClass.classLoader!!.getResource("framed_sudoku_hints.txt")!!.readText().lines()

    private fun puzzle(sample: Int) = Puzzle(
        id = "f$sample",
        puzzleType = 65,
        puzzleTypeName = "framed-sudoku",
        puzzleTypeJpLabel = "フレーム数独",
        difficulty = 2,
        canonRepr = Json.parseToJsonElement(fixture[2 * sample]).jsonObject,
    )

    @Test
    fun `plays every sample from empty to solved exactly like the TS engine`() {
        for (sample in 0..6) {
            val puzzle = puzzle(sample)
            val expected = fixture[2 * sample + 1].split(" ")
            val values = mutableMapOf<String, Int>()
            val seen = mutableListOf<String>()
            while (true) {
                val step = FramedSudokuHinter.nextPlacement(puzzle, values) ?: break
                val key = SudokuHinter.cellKey(step.placement!!.cell)
                seen += "$key=${step.placement!!.value}@${step.depth}"
                values[key] = step.placement!!.value
            }
            assertEquals("sample ${sample + 1}", expected, seen)
            assertEquals(true, FramedSudokuEngine.isComplete(puzzle, values))
        }
    }

    @Test
    fun `cage support keeps the digits some completion uses`() {
        val geo = SudokuHinter.GEOMETRY
        val all = (1..9).fold(0) { m, d -> m or (1 shl d) }
        // Two cells in one row summing to 3: only 1 and 2.
        val row = geo.withCages(listOf(listOf(0, 1) to 3)).cages[0]
        assertArrayEquals(intArrayOf(0b110, 0b110), UnitHinter.cageSupport(row, IntArray(81) { all }))
        // Two cells sharing no unit may repeat: 1 + 1 = 2.
        val apart = geo.withCages(listOf(listOf(0, 13) to 2)).cages[0]
        assertArrayEquals(intArrayOf(0b10, 0b10), UnitHinter.cageSupport(apart, IntArray(81) { all }))
        // Two row cells can't reach 18 (9 + 9 repeats in the row).
        assertNull(UnitHinter.cageSupport(geo.withCages(listOf(listOf(0, 1) to 18)).cages[0], IntArray(81) { all }))
    }
}
