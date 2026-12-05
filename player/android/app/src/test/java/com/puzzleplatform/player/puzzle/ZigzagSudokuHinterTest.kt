package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * Parity with the TS engine (player/solver, nextPlacement on type 52): playing the three
 * doc samples (docs/zigzag-sudoku) from empty, by hints alone, gives the same cells,
 * digits and rungs. The fixture (resources/zigzag_sudoku_hints.txt) holds per sample the
 * canon on one line and the TS sequence ("col,row=digit@depth") on the next.
 */
class ZigzagSudokuHinterTest {

    private val fixture = javaClass.classLoader!!.getResource("zigzag_sudoku_hints.txt")!!.readText().lines()

    private fun puzzle(sample: Int) = Puzzle(
        id = "z$sample",
        puzzleType = 52,
        puzzleTypeName = "zigzag-sudoku",
        puzzleTypeJpLabel = "ジグザグ数独",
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
                val step = ZigzagSudokuHinter.nextPlacement(puzzle, values) ?: break
                val key = SudokuHinter.cellKey(step.placement!!.cell)
                seen += "$key=${step.placement!!.value}@${step.depth}"
                values[key] = step.placement!!.value
            }
            assertEquals(expected, seen)
            assertEquals(true, ZigzagSudokuEngine.isComplete(puzzle, values))
        }
    }

    @Test
    fun `the rooms are the box units`() {
        val geo = ZigzagSudokuHinter.geometry(ZigzagSudokuEngine.parseWalls(puzzle(0)))
        assertEquals(27, geo.units.size)
        // Room 1 of board 1: the top-left room, reaching down to (col 0, row 3).
        assertEquals(listOf(0, 1, 2, 9, 10, 18, 19, 20, 27), geo.units[18].toList())
        assertEquals("room 1", geo.unitLabel(18))
    }
}
