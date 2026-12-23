package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.ColorNonogramEngine.Board
import com.puzzleplatform.player.puzzle.ColorNonogramEngine.CROSSED
import com.puzzleplatform.player.puzzle.ColorNonogramEngine.Run
import com.puzzleplatform.player.puzzle.NonogramEngine.ClueStatus.ERROR
import com.puzzleplatform.player.puzzle.NonogramEngine.ClueStatus.NORMAL
import com.puzzleplatform.player.puzzle.NonogramEngine.ClueStatus.SATISFIED
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import kotlin.random.Random

/** Mirrors colorNonogramRules.test.ts and the solver's color-nonogram/model.test.ts. */
class ColorNonogramEngineTest {

    private fun json(text: String) = Json.parseToJsonElement(text) as JsonObject

    private fun clues(grid: List<IntArray>, palette: List<String>) = Board(
        palette,
        grid.map { ColorNonogramEngine.runsOf(it) },
        grid[0].indices.map { c -> ColorNonogramEngine.runsOf(IntArray(grid.size) { grid[it][c] }) },
    )

    // red red blue / blue . red
    private val grid = listOf(intArrayOf(1, 1, 2), intArrayOf(2, 0, 1))
    private val board = clues(grid, listOf("red", "blue"))
    private val puzzle: Puzzle = ColorNonogramAuthoring.previewPuzzle(board).copy(solutionRepr = json("""{"cells":[[1,1,2],[2,0,1]]}"""))
    private val solved = mapOf("0,0" to 1, "1,0" to 1, "2,0" to 2, "0,1" to 2, "2,1" to 1)
    private val sample = ColorNonogramEngine.parseBoard(
        json(File("../../../docs/color-nonogram/board-color-nonogram-1.canon.json").readText()),
    )

    @Test
    fun answer_roundTripsWithCrosses() {
        val values = mapOf("0,0" to 1, "2,0" to 2, "1,1" to CROSSED)
        val answer = ColorNonogramEngine.extractAnswer(puzzle, values + mapOf("1,0" to 7, "9,9" to 1))
        assertEquals(json("""{"cells":[[1,0,2],[0,-1,0]]}"""), answer)
        assertEquals(values, ColorNonogramEngine.restoreUserValues(puzzle, answer))
        assertEquals(50.0, ColorNonogramEngine.computeProgress(puzzle, values), 1e-9)
    }

    @Test
    fun complete_needsTheRightColors() {
        assertTrue(ColorNonogramEngine.isComplete(puzzle, solved))
        assertTrue(ColorNonogramEngine.isComplete(puzzle, solved + ("1,1" to CROSSED)))
        assertFalse(ColorNonogramEngine.isComplete(puzzle, solved + ("2,1" to 2)))
        assertFalse(ColorNonogramEngine.isComplete(puzzle, solved - "2,1"))
    }

    @Test
    fun matchesSolution_byColorAndCross() {
        assertEquals(true, ColorNonogramEngine.matchesSolution(puzzle, mapOf("0,0" to 1, "1,1" to CROSSED)))
        assertEquals(false, ColorNonogramEngine.matchesSolution(puzzle, mapOf("0,0" to 2)))
        assertEquals(false, ColorNonogramEngine.matchesSolution(puzzle, mapOf("0,0" to CROSSED)))
        assertNull(ColorNonogramEngine.matchesSolution(puzzle.copy(solutionRepr = null), emptyMap()))
    }

    @Test
    fun strokes_neverOverwriteAnAnsweredCell() {
        fun drag(tool: Int, vararg line: Int): List<Int> {
            val stroke = ColorNonogramEngine.strokeFor(tool, line[0])
            return line.map(stroke::apply)
        }
        assertEquals(listOf(1, 2, CROSSED, 1), drag(1, 0, 2, CROSSED, 0))
        assertEquals(listOf(2, 1, 1), drag(1, 2, 0, 0))
        assertEquals(listOf(0, 0, 2, CROSSED, 0), drag(1, 1, 1, 2, CROSSED, 0))
        assertEquals(listOf(CROSSED, 1, CROSSED), drag(CROSSED, 0, 1, 0))
        assertEquals(listOf(0, 0, 0, 0), drag(0, 1, 2, CROSSED, 0))
    }

    @Test
    fun thumbnail_isThePictureInColor() {
        val t = ColorNonogramEngine.renderThumbnail(puzzle, ColorNonogramEngine.extractAnswer(puzzle, solved + ("1,1" to CROSSED)))!!
        val red = board.ink(1).argb
        val blue = board.ink(2).argb
        assertEquals(3 to 2, t.width to t.height)
        assertArrayEquals(intArrayOf(red, red, blue, blue, 0xFFFFFFFF.toInt(), red), t.cells)
    }

    @Test
    fun lineSolver_agreesWithBruteForce() {
        val rnd = Random(42)
        repeat(600) {
            val n = 1 + rnd.nextInt(6)
            val truth = IntArray(n) { rnd.nextInt(3) }
            val runs = ColorNonogramEngine.runsOf(truth)
            val honest = rnd.nextDouble() < 0.7
            val cells = IntArray(n) { i ->
                val mask = rnd.nextInt(8)
                if (rnd.nextBoolean()) 7 else if (honest) mask or (1 shl truth[i]) else mask
            }
            val want = IntArray(n)
            var any = false
            var total = 1
            repeat(n) { total *= 3 }
            for (code in 0 until total) {
                var rest = code
                val line = IntArray(n) { (rest % 3).also { rest /= 3 } }
                if (line.indices.any { cells[it] and (1 shl line[it]) == 0 } || ColorNonogramEngine.runsOf(line) != runs) continue
                any = true
                for (i in line.indices) want[i] = want[i] or (1 shl line[i])
            }
            val got = ColorNonogramHinter.analyzeLine(cells, runs)
            if (any) assertArrayEquals(want, got!!.masks) else assertNull(got)
        }
    }

    @Test
    fun lineStatus_dimsSettledRunsAndFlagsMisfits() {
        val runs = listOf(Run(2, 1), Run(1, 2))
        assertEquals(listOf(SATISFIED, NORMAL), ColorNonogramHinter.lineStatus(intArrayOf(1, 1, 0, 0, 0), runs, 2))
        assertEquals(listOf(SATISFIED, SATISFIED), ColorNonogramHinter.lineStatus(intArrayOf(1, 1, 2, 0, 0), runs, 2))
        assertEquals(listOf(NORMAL, NORMAL), ColorNonogramHinter.lineStatus(intArrayOf(1, 0, 0, 0, 0), runs, 2))
        assertEquals(listOf(ERROR, ERROR), ColorNonogramHinter.lineStatus(intArrayOf(2, 0, 0, 0, 0), runs, 2))
    }

    /** Follow hints until none fires; returns the marks and the techniques used. */
    private fun playOut(board: Board, solution: List<IntArray>?): Pair<Map<String, Int>, Set<String>> {
        val values = mutableMapOf<String, Int>()
        val used = mutableSetOf<String>()
        while (true) {
            val step = ColorNonogramHinter.nextHint(board, values) ?: return values to used
            used += step.technique
            assertTrue(step.explanation, step.placements.isNotEmpty())
            for ((cell, value) in step.placements) {
                if (solution != null) {
                    assertEquals(solution[cell / board.cols][cell % board.cols].let { if (it == 0) CROSSED else it }, value)
                }
                assertNull(values.put(NonogramHinter.cellKey(cell, board.cols), value))
            }
        }
    }

    @Test
    fun hints_solveTheSample() {
        val (values, _) = playOut(sample, null)
        assertEquals(625, values.size)
        assertTrue(ColorNonogramEngine.isComplete(ColorNonogramAuthoring.previewPuzzle(sample), values))
    }

    @Test
    fun hints_twoLineStepWhereNoLineMoves() {
        // NonogramHinterTest's probe board, in one color.
        val probe = listOf("011011", "000101", "100100", "100110", "110010", "010111").map { row -> IntArray(6) { row[it] - '0' } }
        assertTrue("two-lines" in playOut(clues(probe, listOf("black")), probe).second)
    }

    @Test
    fun hints_flagAMisfitAndReveal() {
        val step = ColorNonogramHinter.nextHint(sample, mapOf("0,0" to 1))!!
        assertEquals("line-contradiction", step.technique)
        assertTrue(step.explanation.startsWith("Row 1 (clue 3 blue, 1 blue, 1 black, 8 blue)"))
        val reveal = ColorNonogramHinter.reveal(puzzle, mapOf("0,0" to 1))
        assertNotNull(reveal)
        assertEquals(listOf(NonogramHinter.Placement(1, 1)), reveal!!.placements)
        assertNull(ColorNonogramHinter.reveal(puzzle.copy(solutionRepr = null), emptyMap()))
    }
}
