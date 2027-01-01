package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.OreDangoEngine.Board
import com.puzzleplatform.player.puzzle.OreDangoEngine.Point
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.int
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class OreDangoEngineTest {

    // Unit tests run from the app module directory.
    private fun json(path: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/ore-dango/$path").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 58,
        puzzleTypeName = "ore-dango",
        puzzleTypeJpLabel = "おれだんご",
        difficulty = 1,
        canonRepr = canon,
    )

    private val samples = listOf("board-ore-dango-1", "board-ore-dango-2", "board-ore-dango-3", "board-ore-dango-4")

    /** The sample's black circles as player values, the other circles dotted when [dots]. */
    private fun solved(name: String, dots: Boolean = false): Map<String, Int> {
        val canon = OreDangoEngine.boardFromCanon(json("$name.canon.json"))
        val out = HashMap<String, Int>()
        (json("$name.solution.json")["states"] as JsonArray).forEachIndexed { r, row ->
            (row as JsonArray).forEachIndexed { c, x ->
                val s = (x as JsonPrimitive).int
                if (s == 1) out["$c,$r"] = 1 else if (dots && canon.isCircle(r, c)) out["$c,$r"] = 2
            }
        }
        return out
    }

    // 1x4 row: a skewer of the first three circles with a 1 on its end, the last alone.
    private val strip = Board(listOf(listOf(1, 1, 1, 1)), listOf(listOf(1, -1, -1, -1)), listOf(listOf(0, 0, 0, 1), listOf(0, 1, 0, 2)))

    @Test
    fun samplesAreSolvedByTheirSolutions() {
        for (name in samples) {
            val p = puzzle(json("$name.canon.json"))
            assertTrue(name, OreDangoEngine.isComplete(p, solved(name)))
            assertTrue(name, OreDangoEngine.isComplete(p, solved(name, dots = true)))
            val board = OreDangoEngine.parseBoard(p)
            val errors = OreDangoEngine.errors(board, OreDangoEngine.states(board, solved(name, dots = true)))
            assertTrue(name, errors.clues.isEmpty() && errors.cells.isEmpty())
            assertEquals(name, 100.0, OreDangoEngine.computeProgress(p, solved(name, dots = true)), 1e-9)
            assertFalse(name, OreDangoEngine.isComplete(p, emptyMap()))
        }
    }

    @Test
    fun countsAndThreeAlike() {
        fun st(vararg s: Int) = arrayOf(s)
        assertFalse(OreDangoEngine.isSolved(strip, st(1, 0, 0, 0))) // three whites in the row
        assertTrue(OreDangoEngine.isSolved(strip, st(1, 0, 0, 1)))
        assertFalse(OreDangoEngine.isSolved(strip, st(1, 1, 0, 1))) // the skewer has 2
    }

    @Test
    fun errorsMatchTheWebBoard() {
        fun e(vararg s: Int) = OreDangoEngine.errors(strip, arrayOf(s))
        assertEquals(setOf(0 to 0), e(1, 1, 0, 0).clues)
        assertTrue(e(2, 0, 2, 0).clues.isEmpty())
        assertEquals(setOf(0 to 0), e(2, 2, 2, 0).clues)
        assertEquals(setOf(0 to 0, 0 to 1, 0 to 2), e(2, 2, 2, 0).cells)
        assertEquals(setOf(0 to 1, 0 to 2, 0 to 3), e(0, 1, 1, 1).cells)
    }

    @Test
    fun skewersAndSequencesSkipEmptyPoints() {
        val b = Board(
            listOf(listOf(1, 0, 1), listOf(0, 1, 0), listOf(1, 0, 1)),
            List(3) { List(3) { -1 } },
            listOf(listOf(0, 2, 1, 1), listOf(1, 1, 2, 0)),
        )
        assertEquals(
            listOf(listOf(Point(0, 0)), listOf(Point(0, 2), Point(1, 1), Point(2, 0)), listOf(Point(2, 2))),
            OreDangoEngine.skewers(b),
        )
        val seqs = OreDangoEngine.sequences(b)
        assertTrue(listOf(Point(0, 0), Point(0, 2)) in seqs)
        assertTrue(listOf(Point(0, 2), Point(2, 2)) in seqs)
    }

    @Test
    fun answersRoundTripAndEmptyPointsTakeNoInput() {
        val canon = OreDangoEngine.canonOf(Board(listOf(listOf(1, 0), listOf(1, 1)), List(2) { List(2) { -1 } }, emptyList()))
        val p = puzzle(canon)
        val values = mapOf("0,0" to 1, "1,1" to 2, "1,0" to 1)
        val answer = OreDangoEngine.extractAnswer(p, values)
        assertEquals("""{"states":[[1,0],[0,2]]}""", answer.toString())
        assertEquals(mapOf("0,0" to 1, "1,1" to 2), OreDangoEngine.restoreUserValues(p, answer))
        assertEquals(200.0 / 3, OreDangoEngine.computeProgress(p, values), 1e-9)
        assertNull(OreDangoEngine.shadeGroup(p, 1, 0))
        assertEquals(ShadeGroup(listOf(0 to 1)), OreDangoEngine.shadeGroup(p, 0, 1))
        assertEquals(mapOf("0,0" to 1), ShadeCycle.tap(OreDangoEngine, p, emptyMap(), 0, 0))
        assertEquals(emptyMap<String, Int>(), ShadeCycle.tap(OreDangoEngine, p, emptyMap(), 1, 0))
    }
}
