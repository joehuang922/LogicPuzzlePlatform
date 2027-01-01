package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.MiddleLoopEngine.Board
import com.puzzleplatform.player.puzzle.MiddleLoopEngine.CROSS
import com.puzzleplatform.player.puzzle.MiddleLoopEngine.Dot
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class MiddleLoopEngineTest {

    // Unit tests run from the app module directory.
    private fun json(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/middle-loop/$name.json").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 76,
        puzzleTypeName = "middle-loop",
        puzzleTypeJpLabel = "ミッドループ",
        difficulty = 1,
        canonRepr = canon,
    )

    private fun board(cols: Int, rows: Int, vararg dots: Pair<Int, Int>) = Board(rows, cols, dots.map { (r, c) -> Dot(r, c) })

    /** userValues for a path through cells given as "rc" digits, and for × marks. */
    private fun values(path: String, crosses: String = ""): Map<String, Int> = buildMap {
        path.split(" ").filter { it.isNotEmpty() }.map { it[0].digitToInt() to it[1].digitToInt() }
            .zipWithNext { a, b -> put(com.puzzleplatform.player.ui.board.LoopStroke.segmentKey(a, b), 1) }
        for (s in crosses.split(" ").filter { it.isNotEmpty() }) put("m:${s[0]},${s[1]}", CROSS)
    }

    private fun solved(board: Board, path: String) = MiddleLoopEngine.isComplete(puzzle(MiddleLoopEngine.canonOf(board)), values(path))

    private fun brokenDots(board: Board, path: String, crosses: String = "") =
        MiddleLoopEngine.brokenClues(board, values(path, crosses)).dots.map { it.dr to it.dc }.toSet()

    private val ring = "00 01 02 12 22 21 20 10 00"

    @Test
    fun registered() = assertEquals(MiddleLoopEngine, PuzzleEngines.forType(76))

    @Test
    fun samplesSolveAndRoundTrip() {
        for (i in 1..3) {
            val name = "board-middle-loop-$i"
            val p = puzzle(json("$name.canon"))
            val board = MiddleLoopEngine.parseBoard(p)
            val loop = MiddleLoopEngine.restoreUserValues(p, json("$name.solution"))
            // A × on every cell the loop skips.
            val deg = CountryRoadEngine.degrees(board.rows, board.cols, CountryRoadEngine.loop(board.rows, board.cols, loop))
            val all = loop + buildMap {
                for (r in 0 until board.rows) for (c in 0 until board.cols) if (deg[r][c] == 0) put("m:$r,$c", CROSS)
            }
            assertTrue(name, MiddleLoopEngine.isComplete(p, all))
            assertEquals(name, 100.0, MiddleLoopEngine.computeProgress(p, all), 1e-9)
            assertEquals(name, all, MiddleLoopEngine.restoreUserValues(p, MiddleLoopEngine.extractAnswer(p, all)))
            // Any part of the solution leaves every dot possible.
            for (k in 2..6) {
                val part = all.entries.filterIndexed { at, _ -> at % k != 0 }.associate { it.key to it.value }
                assertEquals(name, MiddleLoopEngine.Broken(emptySet(), emptySet()), MiddleLoopEngine.brokenClues(board, part))
                assertFalse(name, MiddleLoopEngine.isComplete(p, part))
            }
        }
    }

    @Test
    fun wantsEachDotInTheExactMiddle() {
        assertTrue(solved(board(3, 3, 1 to 3, 3 to 5), ring))
        for (dot in listOf(1 to 2, 1 to 1, 3 to 3)) assertFalse("$dot", solved(board(3, 3, dot), ring))
        assertTrue(solved(board(2, 2, 1 to 2, 2 to 1), "00 01 11 10 00"))
        assertTrue(solved(board(4, 2, 1 to 4), "00 01 02 03 13 12 11 10 00"))
        assertFalse(solved(board(4, 2, 1 to 4, 3 to 2), "00 01 02 03 13 12 11 10 00"))
        assertFalse(solved(board(3, 3, 1 to 3), ring.dropLast(3)))
    }

    @Test
    fun aDotIsBrokenOnlyOnceItCantBeAMiddle() {
        val none = emptySet<Pair<Int, Int>>()
        val inCell = board(5, 2, 1 to 5)
        val red = setOf(1 to 5)
        assertEquals(none, brokenDots(inCell, ""))
        assertEquals(none, brokenDots(inCell, "02 03 13"))
        assertEquals(red, brokenDots(inCell, "13 03 02 01 00"))
        assertEquals(red, brokenDots(inCell, "02 03", "01"))
        assertEquals(none, brokenDots(inCell, "02 03", "00"))
        assertEquals(red, brokenDots(inCell, "02 03 04", "00"))
        assertEquals(red, brokenDots(inCell, "12 02 03"))
        assertEquals(red, brokenDots(inCell, "", "02"))
        assertEquals(setOf(1 to 3), brokenDots(board(5, 2, 1 to 3), "01 02 03"))
        val between = board(4, 2, 1 to 4)
        assertEquals(none, brokenDots(between, "11 01 02 12"))
        assertEquals(setOf(1 to 4), brokenDots(between, "11 01 02 03"))
        assertEquals(setOf(1 to 4), brokenDots(between, "", "01"))
        assertEquals(none, brokenDots(between, "", "00"))
    }

    @Test
    fun branchesAndLoopsClosedTooEarlyAreBroken() {
        fun red(board: Board, values: Map<String, Int>) = MiddleLoopEngine.brokenClues(board, values).segments.size
        val square = values("00 01 11 10 00")
        assertEquals(3, red(board(5, 3), values("00 01 02 01 11")))
        assertEquals(0, red(board(5, 3, 1 to 2), square))
        assertEquals(4, red(board(5, 3, 1 to 2, 1 to 8), square))
        assertEquals(0, red(board(5, 3, 3 to 3), square))
        assertEquals(4, red(board(5, 3), square + values("03 04")))
    }

    @Test
    fun progressCountsFinishedDots() {
        val p = puzzle(MiddleLoopEngine.canonOf(board(3, 3, 1 to 3, 3 to 5)))
        assertEquals(0.0, MiddleLoopEngine.computeProgress(p, values("00 01 02 12")), 1e-9)
        assertEquals(50.0, MiddleLoopEngine.computeProgress(p, values("10 00 01 02 12")), 1e-9)
        assertEquals(100.0, MiddleLoopEngine.computeProgress(p, values(ring)), 1e-9)
    }

    @Test
    fun tapsSnapToCellsAndLinesOnly() {
        fun near(x: Float, y: Float) = MiddleLoopEngine.nearestDotPlace(3, 4, x, y)
        assertEquals(Dot(1, 1), near(0.5f, 0.5f))
        assertEquals(Dot(1, 2), near(1.04f, 0.45f))
        assertEquals(Dot(2, 3), near(1.1f, 1.02f))
        assertEquals(Dot(3, 1), near(0.05f, 1.5f))
        assertEquals(Dot(5, 7), near(3.99f, 2.99f))
        assertNull(near(-0.1f, 1f))
    }

    @Test
    fun marksRideTheShadeCycle() {
        val p = puzzle(json("board-middle-loop-1.canon"))
        assertEquals("m:1,2", MiddleLoopEngine.cellKey(2, 1))
        assertEquals(mapOf("m:1,1" to CROSS), ShadeCycle.tap(MiddleLoopEngine, p, emptyMap(), 1, 1))
    }
}
