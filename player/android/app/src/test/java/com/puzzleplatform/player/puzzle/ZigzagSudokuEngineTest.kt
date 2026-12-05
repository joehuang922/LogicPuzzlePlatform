package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** Engine checks on sample board 1 (Question 179), whose one solution is [SOLUTION]. */
class ZigzagSudokuEngineTest {

    private val q179 = puzzle(sampleCanon(1))
    private val hints = ZigzagSudokuEngine.parseHints(q179)

    /** The player's entries that complete [SOLUTION] around the givens. */
    private fun solvedValues(): Map<String, Int> = buildMap {
        for (r in 0 until 9) for (c in 0 until 9) if (hints[r][c] == 0) put("$c,$r", SOLUTION[r][c])
    }

    @Test
    fun `every sample has nine rooms of nine cells`() {
        for (n in 1..3) {
            val rooms = ZigzagSudokuEngine.rooms(ZigzagSudokuEngine.parseWalls(sampleCanon(n)))
            val sizes = rooms.flatMap { it.asList() }.groupingBy { it }.eachCount()
            assertEquals(List(9) { 9 }, sizes.values.toList())
        }
    }

    @Test
    fun `the solution completes the board`() {
        val values = solvedValues()
        assertTrue(ZigzagSudokuEngine.isComplete(q179, values))
        assertTrue(ZigzagSudokuEngine.findConflicts(q179, values).isEmpty())
        assertEquals(100.0, ZigzagSudokuEngine.computeProgress(q179, values), 1e-9)
    }

    @Test
    fun `conflicts follow the rooms, not the 3x3 boxes`() {
        // (col 0, row 6) is in a room with the given 1 at (col 1, row 3), in another box.
        assertEquals(setOf("0,6", "1,3"), ZigzagSudokuEngine.findConflicts(q179, mapOf("0,6" to 1)))
        // (col 1, row 0) shares its box with the given 5 at (col 2, row 1), not its room.
        assertTrue(ZigzagSudokuEngine.findConflicts(q179, mapOf("1,0" to 5)).isEmpty())
        assertFalse(ZigzagSudokuEngine.isComplete(q179, solvedValues() + ("1,0" to 6)))
    }

    @Test
    fun `answer and progress follow sudoku, notes included`() {
        val values = mapOf("1,0" to 5, "n:2,0:6" to 1, "n:1,0:4" to 1)
        val answer = ZigzagSudokuEngine.extractAnswer(q179, values)
        val row0 = (answer["hints"] as JsonArray)[0] as JsonArray
        assertEquals(listOf(8, 5, 0), row0.take(3).map { (it as JsonPrimitive).content.toInt() })
        val notes = ((answer["notes"] as JsonArray)[0] as JsonArray)
        assertEquals(JsonArray(listOf(JsonPrimitive(6))), notes[2])
        assertEquals(JsonArray(emptyList()), notes[1])
        assertEquals(mapOf("1,0" to 5, "n:2,0:6" to 1), ZigzagSudokuEngine.restoreUserValues(q179, answer))
        val empty = hints.sumOf { row -> row.count { it == 0 } }
        assertEquals(100.0 / empty, ZigzagSudokuEngine.computeProgress(q179, values), 1e-9)
    }

    @Test
    fun `the engine is registered`() {
        assertEquals(ZigzagSudokuEngine, PuzzleEngines.forType(52))
    }

    companion object {
        val SOLUTION = listOf(
            intArrayOf(8, 5, 6, 1, 3, 7, 9, 2, 4),
            intArrayOf(1, 4, 5, 9, 6, 2, 8, 7, 3),
            intArrayOf(2, 9, 7, 4, 5, 8, 1, 3, 6),
            intArrayOf(3, 1, 4, 2, 8, 5, 6, 9, 7),
            intArrayOf(7, 8, 3, 6, 2, 9, 4, 1, 5),
            intArrayOf(6, 3, 1, 5, 7, 4, 2, 8, 9),
            intArrayOf(5, 2, 9, 3, 1, 6, 7, 4, 8),
            intArrayOf(9, 7, 2, 8, 4, 3, 5, 6, 1),
            intArrayOf(4, 6, 8, 7, 9, 1, 3, 5, 2),
        )

        fun puzzle(canon: JsonObject) = Puzzle(
            id = "q179",
            puzzleType = 52,
            puzzleTypeName = "zigzag-sudoku",
            puzzleTypeJpLabel = "ジグザグ数独",
            difficulty = 2,
            canonRepr = canon,
        )

        fun sampleCanon(n: Int): JsonObject =
            Json.parseToJsonElement(File("../../../docs/zigzag-sudoku/zigzag-sudoku-board-$n.canon.json").readText()).jsonObject
    }
}
