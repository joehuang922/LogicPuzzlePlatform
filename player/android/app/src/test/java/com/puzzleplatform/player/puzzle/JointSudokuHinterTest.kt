package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Parity with the TS engine (player/solver, nextPlacement on type 64): playing both doc
 * samples (docs/joint-sudoku) from empty, by hints alone, gives the same cells, digits
 * and rungs. The fixture (resources/joint_sudoku_hints.txt) holds per sample the canon on
 * one line and the TS sequence ("col,row=digit@depth") on the next.
 */
class JointSudokuHinterTest {

    private val fixture = javaClass.classLoader!!.getResource("joint_sudoku_hints.txt")!!.readText().lines()

    private fun puzzle(sample: Int) = Puzzle(
        id = "j$sample",
        puzzleType = 64,
        puzzleTypeName = "joint-sudoku",
        puzzleTypeJpLabel = "ジョイント数独",
        difficulty = 2,
        canonRepr = Json.parseToJsonElement(fixture[2 * sample]).jsonObject,
    )

    @Test
    fun `plays every sample from empty to solved exactly like the TS engine`() {
        for (sample in 0..1) {
            val puzzle = puzzle(sample)
            val n = JointSudokuEngine.size(puzzle)
            val expected = fixture[2 * sample + 1].split(" ")
            val values = mutableMapOf<String, Int>()
            val seen = mutableListOf<String>()
            while (true) {
                val step = JointSudokuHinter.nextPlacement(puzzle, values) ?: break
                val key = SudokuHinter.cellKey(step.placement!!.cell, n)
                seen += "$key=${step.placement!!.value}@${step.depth}"
                values[key] = step.placement!!.value
            }
            assertEquals(expected, seen)
            assertEquals(true, JointSudokuEngine.isComplete(puzzle, values))
        }
    }

    @Test
    fun `filled neighbours bound the candidates across joints and apart pairs`() {
        val puzzle = puzzle(0)
        val geo = JointSudokuHinter.geometry(JointSudokuEngine.parseJoints(puzzle), 7)
        assertEquals(20, geo.joints.size)
        assertEquals(2 * 7 * 6 - 20, geo.apart.size)
        val values = IntArray(49) { id -> JointSudokuEngine.parseHints(puzzle)[id / 7][id % 7] }
        val board = UnitHinter.Board.build(geo, values)
        // (0,1) is joined to the given 3 at (1,1): only 2 or 4.
        assertTrue(board.candidates[7].all { it == 2 || it == 4 })
        // (1,0) is unjoined beside the given 2 at (0,0) and the given 3 at (1,1).
        assertTrue(board.candidates[1].none { it in 1..4 })
    }

    @Test
    fun `the joint rung narrows a joined pair of empty cells`() {
        // A 4x4 with one joint, (0,0)-(1,0), and a given 4 at (2,0): (1,0) is apart from
        // it, so it holds 1 or 2, and the joint pulls (0,0) to 1-3: something fires.
        val joints = UnequalSudokuEngine.Signs(
            right = Array(4) { r -> IntArray(3) { c -> if (r == 0 && c == 0) 1 else 0 } },
            down = Array(3) { IntArray(4) },
        )
        val geo = JointSudokuHinter.geometry(joints, 4)
        val values = IntArray(16).also { it[2] = 4 }
        val step = UnitHinter.nextHint(UnitHinter.Board.build(geo, values))
        assertTrue(step != null)
    }

    @Test
    fun `relationKeep matches the TS masks`() {
        fun bits(vararg d: Int) = d.fold(0) { m, v -> m or (1 shl v) }
        val all = bits(1, 2, 3, 4, 5, 6, 7)
        assertEquals(bits(2, 4), UnitHinter.relationKeep(bits(3), UnitHinter.RelationKind.ADJACENT) and all)
        assertEquals(bits(1, 3, 5, 6, 7), UnitHinter.relationKeep(bits(3), UnitHinter.RelationKind.APART) and all)
        assertEquals(bits(1, 2, 3, 5, 6, 7), UnitHinter.relationKeep(bits(3, 5), UnitHinter.RelationKind.APART) and all)
        assertEquals(all, UnitHinter.relationKeep(bits(2, 6), UnitHinter.RelationKind.APART) and all)
    }

    @Test
    fun `a full board has no hint`() {
        val puzzle = puzzle(0)
        val values = buildMap {
            for (r in 0 until 7) for (c in 0 until 7) put("$c,$r", JointSudokuEngineTest.SOLUTION[r][c])
        }
        assertNull(JointSudokuHinter.nextHint(puzzle, values))
    }
}
