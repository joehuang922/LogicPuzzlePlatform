package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.IcebarnEngine.Step
import com.puzzleplatform.player.ui.board.LoopStroke
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class IcebarnEngineTest {

    // Unit tests run from the app module directory.
    private fun json(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/icebarn/$name.json").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 79,
        puzzleTypeName = "icebarn",
        puzzleTypeJpLabel = "アイスバーン",
        difficulty = 1,
        canonRepr = canon,
    )

    private val example = puzzle(json("rules-example.canon"))
    private val board = IcebarnEngine.parseBoard(example)

    /** userValues for paths through cells given as "rc" digits. */
    private fun values(vararg paths: String): Map<String, Int> = buildMap {
        for (path in paths) path.split(" ").map { it[0].digitToInt() to it[1].digitToInt() }
            .zipWithNext { a, b -> put(LoopStroke.segmentKey(a, b), 1) }
    }

    private fun broken(vararg paths: String, on: IcebarnEngine.Board = board) =
        IcebarnEngine.brokenClues(on, IcebarnEngine.line(on, values(*paths)))

    private fun directions(vararg paths: String) =
        IcebarnEngine.knownDirections(board, IcebarnEngine.line(board, values(*paths))).toSet()

    @Test
    fun registered() = assertEquals(IcebarnEngine, PuzzleEngines.forType(79))

    @Test
    fun samplesSolveAndRoundTrip() {
        for (name in listOf("rules-example", "board-icebarn-1", "board-icebarn-2", "board-icebarn-3")) {
            val p = puzzle(json("$name.canon"))
            val b = IcebarnEngine.parseBoard(p)
            val line = IcebarnEngine.restoreUserValues(p, json("$name.solution"))
            assertTrue(name, IcebarnEngine.isComplete(p, line))
            assertEquals(100.0, IcebarnEngine.computeProgress(p, line), 0.0)
            assertEquals(IcebarnEngine.Broken(emptySet(), emptySet(), emptySet()), IcebarnEngine.brokenClues(b, IcebarnEngine.line(b, line)))
            assertEquals(line.size, IcebarnEngine.knownDirections(b, IcebarnEngine.line(b, line)).size)
            for (key in line.keys) assertFalse("$name without $key", IcebarnEngine.isComplete(p, line - key))
            val marked = line + mapOf("m:0,0" to 2, "m:1,1" to 1)
            assertEquals(marked, IcebarnEngine.restoreUserValues(p, IcebarnEngine.extractAnswer(p, marked)))
        }
    }

    @Test
    fun theWrongWayRoundIsNotSolved() {
        val line = IcebarnEngine.restoreUserValues(example, json("rules-example.solution"))
        val swapped = board.copy(entry = board.out, out = board.entry)
        assertFalse(IcebarnEngine.isComplete(puzzle(IcebarnEngine.canonOf(swapped)), line))
        assertEquals(
            setOf("h:1,2", "v:0,0", "v:3,1", "in", "out"),
            IcebarnEngine.brokenClues(swapped, IcebarnEngine.line(swapped, line)).arrows,
        )
    }

    @Test
    fun progressCountsArrowsAndIceAreas() {
        assertEquals(0.0, IcebarnEngine.computeProgress(example, emptyMap()), 0.0)
        assertEquals(100.0 / 9, IcebarnEngine.computeProgress(example, values("00 10")), 1e-9)
        assertEquals(200.0 / 9, IcebarnEngine.computeProgress(example, values("01 00 10")), 1e-9)
    }

    @Test
    fun directionsComeFromInAndFromArrows() {
        assertEquals(setOf(Step("v:3,0", 0)), directions("40 30", "21 22"))
        assertEquals(setOf(Step("h:0,1", 3), Step("h:0,0", 3), Step("v:0,0", 2), Step("h:1,0", 1)), directions("02 01 00 10 11"))
    }

    @Test
    fun marksTurnsOnIceBranchesAndLoopsButNotACrossing() {
        assertEquals(setOf("h:0,0", "v:0,1"), broken("00 01 11").segments)
        assertEquals(setOf("h:1,0", "h:1,1", "v:1,1"), broken("10 11 12", "11 21").segments)
        assertEquals(setOf("h:4,0", "v:3,0"), broken("30 40 41").segments) // IN is the third
        val white = board.copy(cells = board.cells.map { row -> row.map { 0 } })
        assertEquals(4, broken("10 11 21 20 10", on = white).segments.size)
        assertEquals(emptySet<String>(), broken("20 21 22", "11 21 31").segments)
    }

    @Test
    fun marksArrowsThatDisagreeAndWhatAFinishedLineMisses() {
        val clash = board.copy(h = board.h.mapIndexed { r, row -> if (r == 1) listOf(0, 2, 1, 0) else row })
        assertEquals(setOf("h:1,1", "h:1,2", "v:0,0"), broken("00 10 11 12 13", on = clash).arrows)
        val b = broken("40 41 42 43 44 34", "00 01")
        assertEquals(setOf("h:0,0"), b.segments)
        assertEquals(setOf("h:1,2", "v:0,0", "v:3,1"), b.arrows)
        assertEquals(setOf(0 to 1, 0 to 2, 1 to 4, 2 to 1, 2 to 3, 3 to 0), b.ice)
    }
}
