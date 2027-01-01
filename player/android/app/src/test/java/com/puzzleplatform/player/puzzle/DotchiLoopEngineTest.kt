package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.CountryRoadEngine.Board
import com.puzzleplatform.player.puzzle.CountryRoadEngine.CROSS
import com.puzzleplatform.player.ui.board.LoopStroke
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class DotchiLoopEngineTest {

    // Unit tests run from the app module directory.
    private fun json(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/dotchi-loop/$name.json").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 77,
        puzzleTypeName = "dotchi-loop",
        puzzleTypeJpLabel = "ドッチループ",
        difficulty = 1,
        canonRepr = canon,
    )

    /** A board from rows of ".", "O", "X" and rows of room letters. */
    private fun board(circles: String, rooms: String = circles.map { if (it == ' ') ' ' else 'a' }.joinToString("")): Board {
        val room = rooms.split(" ")
        return Board(
            cells = circles.split(" ").map { row -> row.map { ".OX".indexOf(it) } },
            h = room.zipWithNext { a, b -> a.indices.map { if (a[it] == b[it]) 0 else 1 } },
            v = room.map { row -> row.zipWithNext { a, b -> if (a == b) 0 else 1 } },
        )
    }

    /** userValues for paths through cells given as "rc" digits. */
    private fun values(vararg paths: String): Map<String, Int> = buildMap {
        for (path in paths) path.split(" ").map { it[0].digitToInt() to it[1].digitToInt() }
            .zipWithNext { a, b -> put(LoopStroke.segmentKey(a, b), 1) }
    }

    private val ring = "00 01 02 12 22 21 20 10 00" // round a 3x3 board

    private fun solved(board: Board, vararg paths: String) =
        DotchiLoopEngine.isComplete(puzzle(CountryRoadEngine.canonOf(board)), values(*paths))

    @Test
    fun registered() = assertEquals(DotchiLoopEngine, PuzzleEngines.forType(77))

    @Test
    fun samplesSolveAndRoundTrip() {
        for (i in 1..3) {
            val name = "board-dotchi-loop-$i"
            val p = puzzle(json("$name.canon"))
            val board = DotchiLoopEngine.parseBoard(p)
            val loop = DotchiLoopEngine.restoreUserValues(p, json("$name.solution"))
            // A × on every empty cell the loop skips.
            val deg = CountryRoadEngine.degrees(board.rows, board.cols, CountryRoadEngine.loop(board.rows, board.cols, loop))
            val all = loop + buildMap {
                for (r in 0 until board.rows) for (c in 0 until board.cols) {
                    if (deg[r][c] == 0 && board.number(r, c) == 0) put("m:$r,$c", CROSS)
                }
            }
            assertTrue(name, DotchiLoopEngine.isComplete(p, all))
            assertEquals(name, 100.0, DotchiLoopEngine.computeProgress(p, all), 1e-9)
            assertEquals(name, all, DotchiLoopEngine.restoreUserValues(p, DotchiLoopEngine.extractAnswer(p, all)))
            // Any part of the solution breaks nothing.
            for (k in 2..6) {
                val part = all.entries.filterIndexed { at, _ -> at % k != 0 }.associate { it.key to it.value }
                assertEquals(name, DotchiLoopEngine.Broken(emptySet(), emptySet()), DotchiLoopEngine.brokenClues(board, part))
                assertFalse(name, DotchiLoopEngine.isComplete(p, part))
            }
        }
    }

    @Test
    fun wantsOneWayThroughTheWhiteCirclesOfARoom() {
        assertTrue(solved(board("O.O ... O.."), ring))
        assertTrue(solved(board(".O. O.O ..."), ring))
        assertFalse(solved(board("OO. ... ..."), ring))
        assertTrue(solved(board("OO. ... ...", "abb abb abb"), ring))
    }

    @Test
    fun wantsWhiteCirclesOnAndBlackOnesOffOneLoop() {
        assertTrue(solved(board("... .X. ..."), ring))
        assertFalse(solved(board("... .O. ..."), ring))
        assertFalse(solved(board("..X ... ..."), ring))
        assertFalse(solved(board("... ... ..."), ring.dropLast(3)))
        assertFalse(solved(board("..... ....."), "00 01 11 10 00", "03 04 14 13 03"))
    }

    @Test
    fun circlesAreBrokenOnlyOnceTheLoopBreaksTheirRule() {
        val board = board("OO.X .O.. ....", "aabb aabb bbbb")
        fun red(path: String) = DotchiLoopEngine.brokenClues(board, values(path)).circles
        assertEquals(emptySet<Any>(), red("10 00 01"))
        assertEquals(setOf(0 to 0, 0 to 1), red("10 00 01 02"))
        assertEquals(emptySet<Any>(), red("10 00 01 11"))
        assertEquals(setOf(0 to 3), red("02 03"))
    }

    @Test
    fun branchesAndLoopsClosedTooEarlyAreBroken() {
        val square = "00 01 11 10 00"
        fun red(circles: String, vararg paths: String) =
            DotchiLoopEngine.brokenClues(board("$circles ....."), values(*paths)).segments.size
        assertEquals(3, red(".....", "00 01 02", "01 11"))
        assertEquals(0, red(".....", square))
        assertEquals(0, red("O....", square))
        assertEquals(4, red("O..O.", square))
        assertEquals(4, red(".....", square, "03 04"))
    }

    @Test
    fun progressCountsWhiteCirclesPassed() {
        val p = puzzle(CountryRoadEngine.canonOf(board("OO. ..O ..O")))
        assertEquals(0.0, DotchiLoopEngine.computeProgress(p, values("00 01")), 1e-9)
        assertEquals(50.0, DotchiLoopEngine.computeProgress(p, values("10 00 01 02")), 1e-9)
        assertEquals(100.0, DotchiLoopEngine.computeProgress(p, values(ring)), 1e-9)
    }

    @Test
    fun marksRideTheShadeCycleOnEmptyCellsOnly() {
        val p = puzzle(CountryRoadEngine.canonOf(board(".OX ...")))
        assertEquals(mapOf("m:0,0" to CROSS), ShadeCycle.tap(DotchiLoopEngine, p, emptyMap(), 0, 0))
        assertEquals(emptyMap<String, Int>(), ShadeCycle.tap(DotchiLoopEngine, p, emptyMap(), 1, 0))
        assertEquals(emptyMap<String, Int>(), ShadeCycle.tap(DotchiLoopEngine, p, emptyMap(), 2, 0))
    }
}
