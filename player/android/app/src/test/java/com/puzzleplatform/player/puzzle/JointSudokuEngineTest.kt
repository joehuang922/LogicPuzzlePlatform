package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** Engine checks on sample board 1 (Question 69), whose one solution is [SOLUTION]. */
class JointSudokuEngineTest {

    private val q69 = puzzle(sampleCanon(1))
    private val hints = JointSudokuEngine.parseHints(q69)

    /** The player's entries that complete [SOLUTION] around the givens. */
    private fun solvedValues(): Map<String, Int> = buildMap {
        for (r in 0 until 7) for (c in 0 until 7) if (hints[r][c] == 0) put("$c,$r", SOLUTION[r][c])
    }

    @Test
    fun `the board is a boxless 7x7`() {
        assertEquals(7, JointSudokuEngine.size(q69))
        assertFalse(JointSudokuEngine.dims(q69).boxes)
        assertEquals(1, JointSudokuEngine.parseJoints(q69).right[1][0])
        assertEquals(0, JointSudokuEngine.parseJoints(q69).right[0][0])
    }

    @Test
    fun `the solution completes the board`() {
        val values = solvedValues()
        assertTrue(JointSudokuEngine.isComplete(q69, values))
        assertTrue(JointSudokuEngine.findConflicts(q69, values).isEmpty())
        assertEquals(100.0, JointSudokuEngine.computeProgress(q69, values), 1e-9)
    }

    @Test
    fun `a broken joint and a consecutive unjoined pair mark the gap and both cells`() {
        // right[1][0] joins (0,1) to the given 3 at (1,1): 6 isn't consecutive. (3,0) is a
        // given 7 with no joint to (4,0): 6 is consecutive. Neither repeats a digit.
        val values = mapOf("0,1" to 6, "4,0" to 6)
        assertEquals(setOf(Gap(true, 1, 0), Gap(true, 0, 3)), JointSudokuEngine.findBrokenJoints(q69, values))
        assertEquals(setOf("0,1", "1,1", "3,0", "4,0"), JointSudokuEngine.findConflicts(q69, values))
        assertFalse(JointSudokuEngine.isComplete(q69, values))
    }

    @Test
    fun `a wrong digit that keeps rows and columns fails completion`() {
        // Swap two digits of the solution in row 6 (6 4 5 2 3 1 7): rows stay whole.
        val values = solvedValues().toMutableMap()
        values["0,6"] = 7
        values["6,6"] = 6
        assertFalse(JointSudokuEngine.isComplete(q69, values))
    }

    @Test
    fun `answer and progress follow sudoku on a 7x7, notes included`() {
        val values = mapOf("1,0" to 5, "n:2,0:3" to 1, "n:1,0:4" to 1)
        val answer = JointSudokuEngine.extractAnswer(q69, values)
        val rows = answer["hints"] as JsonArray
        assertEquals(7, rows.size)
        assertEquals(listOf(2, 5, 0, 7, 0, 0, 1), (rows[0] as JsonArray).map { (it as JsonPrimitive).content.toInt() })
        val notes = ((answer["notes"] as JsonArray)[0] as JsonArray)
        assertEquals(JsonArray(listOf(JsonPrimitive(3))), notes[2])
        assertEquals(JsonArray(emptyList()), notes[1])
        assertEquals(mapOf("1,0" to 5, "n:2,0:3" to 1), JointSudokuEngine.restoreUserValues(q69, answer))
        val empty = hints.sumOf { row -> row.count { it == 0 } }
        assertEquals(100.0 / empty, JointSudokuEngine.computeProgress(q69, values), 1e-9)
    }

    @Test
    fun `the on-track check reads the 7x7 solution`() {
        val solved = q69.copy(
            solutionRepr = buildJsonObject {
                put("hints", JsonArray(SOLUTION.map { row -> JsonArray(row.map { JsonPrimitive(it) }) }))
            },
        )
        assertEquals(true, JointSudokuEngine.matchesSolution(solved, mapOf("1,0" to 5)))
        assertEquals(false, JointSudokuEngine.matchesSolution(solved, mapOf("1,0" to 6)))
    }

    @Test
    fun `the engine is registered`() {
        assertEquals(JointSudokuEngine, PuzzleEngines.forType(64))
    }

    companion object {
        val SOLUTION = listOf(
            intArrayOf(2, 5, 3, 7, 4, 6, 1),
            intArrayOf(4, 3, 7, 6, 1, 5, 2),
            intArrayOf(5, 1, 2, 4, 7, 3, 6),
            intArrayOf(1, 7, 6, 3, 5, 2, 4),
            intArrayOf(3, 2, 4, 1, 6, 7, 5),
            intArrayOf(7, 6, 1, 5, 2, 4, 3),
            intArrayOf(6, 4, 5, 2, 3, 1, 7),
        )

        fun puzzle(canon: JsonObject) = Puzzle(
            id = "q69",
            puzzleType = 64,
            puzzleTypeName = "joint-sudoku",
            puzzleTypeJpLabel = "ジョイント数独",
            difficulty = 2,
            canonRepr = canon,
        )

        /** A sample's hand-checked canon from docs/joint-sudoku (tests run from the app module). */
        fun sampleCanon(n: Int): JsonObject =
            Json.parseToJsonElement(File("../../../docs/joint-sudoku/joint-sudoku-board-$n.canon.json").readText()).jsonObject
    }
}
