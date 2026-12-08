package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.NikuzukeEngine.Cell
import com.puzzleplatform.player.puzzle.NikuzukeEngine.Segment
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

class NikuzukeEngineTest {

    // Unit tests run from the app module directory.
    private fun json(path: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/nikuzuke/$path").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 54,
        puzzleTypeName = "nikuzuke",
        puzzleTypeJpLabel = "にくづけ",
        difficulty = 1,
        canonRepr = canon,
    )

    private val samples = listOf("example", "board-nikuzuke-1", "board-nikuzuke-2")

    /** The sample's solution borders as player values. */
    private fun solved(name: String): Map<String, Int> {
        val grids = json("$name.solution.json")["grids"] as JsonObject
        val out = HashMap<String, Int>()
        for (kind in listOf("h", "v")) {
            (grids[kind] as JsonArray).forEachIndexed { r, row ->
                (row as JsonArray).forEachIndexed { c, x -> if ((x as JsonPrimitive).int == 1) out["$kind:$r,$c"] = 1 }
            }
        }
        return out
    }

    @Test
    fun samplesSolveAndRoundTrip() {
        for (name in samples) {
            val p = puzzle(json("$name.canon.json"))
            val values = solved(name)
            assertTrue(name, NikuzukeEngine.isComplete(p, values))
            assertEquals(name, 100.0, NikuzukeEngine.computeProgress(p, values), 1e-9)
            val answer = NikuzukeEngine.extractAnswer(p, values)
            assertEquals(name, json("$name.solution.json"), answer)
            assertEquals(name, values, NikuzukeEngine.restoreUserValues(p, answer))
            val board = NikuzukeEngine.parseBoard(p)
            assertEquals(name, emptySet<Cell>(), NikuzukeEngine.brokenCells(board, NikuzukeEngine.walls(board, values)))
        }
    }

    @Test
    fun aMissingBorderBreaksIt() {
        for (name in samples) {
            val p = puzzle(json("$name.canon.json"))
            val values = solved(name)
            val key = values.keys.first { it.startsWith("v:") }
            assertFalse(name, NikuzukeEngine.isComplete(p, values - key))
        }
    }

    @Test
    fun emptyBoardScoresZero() {
        val p = puzzle(json("example.canon.json"))
        assertFalse(NikuzukeEngine.isComplete(p, emptyMap()))
        assertEquals(0.0, NikuzukeEngine.computeProgress(p, emptyMap()), 1e-9)
        val board = NikuzukeEngine.parseBoard(p)
        assertEquals(emptySet<Cell>(), NikuzukeEngine.brokenCells(board, NikuzukeEngine.walls(board, emptyMap())))
    }

    @Test
    fun diagonalSkeletonJoinsWalledOffCells() {
        val p = puzzle(json("example.canon.json"))
        val board = NikuzukeEngine.parseBoard(p)
        val ids = NikuzukeEngine.blockIds(board, NikuzukeEngine.walls(board, solved("example")))
        assertEquals(ids[0][1], ids[1][2])
        assertEquals(ids[1][2], ids[2][3])
        assertEquals(ids[2][3], ids[3][3])
        assertTrue(ids[0][1] != ids[1][1])
        assertEquals(1, NikuzukeEngine.crossings(NikuzukeEngine.segments(board)).size)
    }

    @Test
    fun errorsFlagSettledBlocksOnly() {
        val p = puzzle(json("example.canon.json"))
        val board = NikuzukeEngine.parseBoard(p)
        // (0,0) walled off alone: a one-cell block holding the 2.
        val w = NikuzukeEngine.walls(board, mapOf("h:0,0" to 1, "v:0,0" to 1))
        assertEquals(setOf(Cell(0, 0)), NikuzukeEngine.brokenCells(board, w))
        // A stray border inside the 7's block (across its horizontal skeleton).
        val stray = NikuzukeEngine.walls(board, solved("example") + ("v:3,0" to 1))
        assertTrue(Cell(3, 0) in NikuzukeEngine.brokenCells(board, stray))
        assertFalse(NikuzukeEngine.isSolved(board, stray))
    }

    @Test
    fun aBlockHoldingACrossingIsBroken() {
        val board = NikuzukeEngine.Board(
            listOf(listOf(4, 0), listOf(0, 0)),
            listOf(listOf(Cell(0, 0), Cell(1, 1)), listOf(Cell(0, 1), Cell(1, 0))),
        )
        val w = NikuzukeEngine.emptyWalls(2, 2)
        assertFalse(NikuzukeEngine.isSolved(board, w))
        assertEquals(4, NikuzukeEngine.brokenCells(board, w).size)
    }

    @Test
    fun segmentsToPathsMatchesTheWebWalk() {
        // Same cases as nikuzukeRules.test.ts.
        assertEquals(
            listOf(listOf(Cell(0, 0), Cell(0, 1), Cell(0, 2)), listOf(Cell(0, 1), Cell(1, 1))),
            NikuzukeEngine.segmentsToPaths(
                listOf(Segment.of(Cell(0, 0), Cell(0, 1)), Segment.of(Cell(0, 1), Cell(0, 2)), Segment.of(Cell(0, 1), Cell(1, 1))),
            ),
        )
        for (name in samples) {
            val board = NikuzukeEngine.parseBoard(puzzle(json("$name.canon.json")))
            assertEquals(name, board.skeletons, NikuzukeEngine.segmentsToPaths(NikuzukeEngine.segments(board)))
        }
    }

    @Test
    fun registeredWithNoThumbnail() {
        assertEquals(NikuzukeEngine, PuzzleEngines.forType(54))
        val p = puzzle(json("example.canon.json"))
        assertNull(NikuzukeEngine.renderThumbnail(p, NikuzukeEngine.extractAnswer(p, solved("example"))))
    }
}
