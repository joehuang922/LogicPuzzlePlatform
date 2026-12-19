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

/** Engine checks on sample board 1 (Question 236), whose one solution is [SOLUTION]. */
class DiffOneSudokuEngineTest {

    private val q236 = puzzle(sampleCanon(1))
    private val hints = DiffOneSudokuEngine.parseHints(q236)

    /** The player's entries that complete [SOLUTION] around the givens. */
    private fun solvedValues(): Map<String, Int> = buildMap {
        for (r in 0 until 9) for (c in 0 until 9) if (hints[r][c] == 0) put("$c,$r", SOLUTION[r][c])
    }

    @Test
    fun `the double lines are read from the canon`() {
        val lines = DiffOneSudokuEngine.parseLines(q236)
        assertEquals(1, lines.right[1][1])
        assertEquals(0, lines.right[0][0])
        assertEquals(1, lines.down[0][4])
        assertEquals(8, lines.right[0].size)
        assertEquals(8, lines.down.size)
    }

    @Test
    fun `the solution completes the board`() {
        val values = solvedValues()
        assertTrue(DiffOneSudokuEngine.isComplete(q236, values))
        assertTrue(DiffOneSudokuEngine.findConflicts(q236, values).isEmpty())
        assertEquals(100.0, DiffOneSudokuEngine.computeProgress(q236, values), 1e-9)
    }

    @Test
    fun `a broken double line and a consecutive plain pair mark the edge and both cells`() {
        // right[1][1] joins (1,1) to the given 4 at (2,1): 8 isn't consecutive. (0,0) is a
        // given 2 with no line to (1,0): 1 is consecutive. Neither repeats a digit.
        val values = mapOf("1,1" to 8, "1,0" to 1)
        assertEquals(setOf(Gap(true, 1, 1), Gap(true, 0, 0)), DiffOneSudokuEngine.findBrokenLines(q236, values))
        assertEquals(setOf("1,1", "2,1", "0,0", "1,0"), DiffOneSudokuEngine.findConflicts(q236, values))
        assertFalse(DiffOneSudokuEngine.isComplete(q236, values))
    }

    @Test
    fun `boxes are units`() {
        // (1,1) and the given 3 at (2,2) share the top-left box, not a row or column.
        assertTrue(DiffOneSudokuEngine.findConflicts(q236, mapOf("1,1" to 3)).contains("1,1"))
    }

    @Test
    fun `answer and progress follow sudoku, notes included`() {
        val values = mapOf("1,0" to 9, "n:2,0:6" to 1, "n:1,0:4" to 1)
        val answer = DiffOneSudokuEngine.extractAnswer(q236, values)
        val rows = answer["hints"] as JsonArray
        assertEquals(9, rows.size)
        assertEquals(listOf(2, 9, 0, 0, 0, 5, 8, 0, 0), (rows[0] as JsonArray).map { (it as JsonPrimitive).content.toInt() })
        val notes = ((answer["notes"] as JsonArray)[0] as JsonArray)
        assertEquals(JsonArray(listOf(JsonPrimitive(6))), notes[2])
        assertEquals(JsonArray(emptyList()), notes[1])
        assertEquals(mapOf("1,0" to 9, "n:2,0:6" to 1), DiffOneSudokuEngine.restoreUserValues(q236, answer))
        val empty = hints.sumOf { row -> row.count { it == 0 } }
        assertEquals(100.0 / empty, DiffOneSudokuEngine.computeProgress(q236, values), 1e-9)
    }

    @Test
    fun `the on-track check reads the solution`() {
        val solved = q236.copy(
            solutionRepr = buildJsonObject {
                put("hints", JsonArray(SOLUTION.map { row -> JsonArray(row.map { JsonPrimitive(it) }) }))
            },
        )
        assertEquals(true, DiffOneSudokuEngine.matchesSolution(solved, mapOf("1,0" to 9)))
        assertEquals(false, DiffOneSudokuEngine.matchesSolution(solved, mapOf("1,0" to 6)))
    }

    @Test
    fun `the engine is registered`() {
        assertEquals(DiffOneSudokuEngine, PuzzleEngines.forType(67))
    }

    companion object {
        val SOLUTION = listOf("296475831", "754183296", "813296574", "529617483", "387954612", "461328957", "972541368", "648739125", "135862749")
            .map { row -> row.map { it - '0' }.toIntArray() }

        fun puzzle(canon: JsonObject) = Puzzle(
            id = "q236",
            puzzleType = 67,
            puzzleTypeName = "diff-1-sudoku",
            puzzleTypeJpLabel = "一差ナンプレ",
            difficulty = 3,
            canonRepr = canon,
        )

        /** A sample's hand-checked canon from docs/diff-1-sudoku (tests run from the app module). */
        fun sampleCanon(n: Int): JsonObject =
            Json.parseToJsonElement(File("../../../docs/diff-1-sudoku/diff-1-sudoku-board-$n.canon.json").readText()).jsonObject
    }
}
