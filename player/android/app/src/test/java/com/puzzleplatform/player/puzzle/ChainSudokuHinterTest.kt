package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * Parity with the TS engine (player/solver, nextPlacement on type 53): playing the four
 * doc samples (docs/chain-sudoku) from empty, by hints alone, gives the same cells,
 * digits and rungs. The fixture (resources/chain_sudoku_hints.txt) holds per sample the
 * canon on one line and the TS sequence ("col,row=digit@depth") on the next.
 */
class ChainSudokuHinterTest {

    private val fixture = javaClass.classLoader!!.getResource("chain_sudoku_hints.txt")!!.readText().lines()

    private fun puzzle(sample: Int) = Puzzle(
        id = "c$sample",
        puzzleType = 53,
        puzzleTypeName = "chain-sudoku",
        puzzleTypeJpLabel = "数鎖数独",
        difficulty = 2,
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
                val step = ChainSudokuHinter.nextPlacement(puzzle, values) ?: break
                val key = SudokuHinter.cellKey(step.placement!!.cell, 6)
                seen += "$key=${step.placement!!.value}@${step.depth}"
                values[key] = step.placement!!.value
            }
            assertEquals(expected, seen)
            assertEquals(true, ChainSudokuEngine.isComplete(puzzle, values))
        }
    }

    @Test
    fun `the chains are the box units`() {
        val geo = ChainSudokuHinter.geometry(ChainSudokuEngine.parseLinks(puzzle(0)), 6)
        assertEquals(18, geo.units.size)
        // Chain 1 of board 1 starts at the top-left cell.
        assertEquals(0, geo.units[12].first())
        assertEquals("chain 1", geo.unitLabel(12))
    }
}
