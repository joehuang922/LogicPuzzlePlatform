package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.KinkonkanEngine.Board
import com.puzzleplatform.player.puzzle.KinkonkanEngine.Broken
import com.puzzleplatform.player.puzzle.KinkonkanEngine.Side
import com.puzzleplatform.player.puzzle.KinkonkanEngine.Slot
import com.puzzleplatform.player.ui.board.kinkonkanSlotAt
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** The example on the rules page, as in kinkonkanRules.test.ts. */
internal val KINKONKAN_EXAMPLE = Board(
    h = listOf(listOf(0, 1, 1, 1, 0), listOf(1, 1, 0, 0, 1), listOf(1, 0, 0, 1, 1), listOf(0, 1, 1, 1, 0)),
    v = listOf(listOf(0, 1, 0, 0), listOf(1, 0, 1, 1), listOf(0, 1, 1, 0), listOf(1, 1, 0, 1), listOf(0, 0, 1, 0)),
    top = listOf("", "D2", "", "E3", ""),
    right = listOf("B2", "B2", "", "F1", "E3"),
    bottom = listOf("", "A1", "D2", "C1", "F1"),
    left = listOf("", "C1", "A1", "", ""),
)

class KinkonkanEngineTest {
    private val example = KINKONKAN_EXAMPLE
    private val answer = arrayOf(
        intArrayOf(1, 0, 0, 1, 0), intArrayOf(0, 0, 0, 2, 0), intArrayOf(0, 2, 2, 0, 0),
        intArrayOf(0, 0, 0, 0, 1), intArrayOf(2, 0, 0, 0, 0),
    )
    private val empty = Array(5) { IntArray(5) }

    private fun cells(vararg at: Pair<String, Int>) = KinkonkanEngine.cells(5, 5, at.associate { (k, v) -> "c:$k" to v })

    // Unit tests run from the app module directory.
    private fun json(name: String): JsonObject =
        Json.parseToJsonElement(File("../../../docs/kinkonkan/$name.json").readText()) as JsonObject

    private fun puzzle(canon: JsonObject) = Puzzle(
        id = "p1",
        puzzleType = 78,
        puzzleTypeName = "kinkonkan",
        puzzleTypeJpLabel = "キンコンカン",
        difficulty = 1,
        canonRepr = canon,
    )

    @Test
    fun registered() = assertEquals(KinkonkanEngine, PuzzleEngines.forType(78))

    @Test
    fun samplesSolveAndRoundTrip() {
        for (i in 1..3) {
            val name = "board-kinkonkan-$i"
            val p = puzzle(json("$name.canon"))
            val board = KinkonkanEngine.parseBoard(p)
            val mirrors = KinkonkanEngine.restoreUserValues(p, json("$name.solution"))
            assertTrue(name, KinkonkanEngine.isComplete(p, mirrors))
            // A • on every cell without a mirror.
            val all = buildMap {
                for (r in 0 until board.rows) for (c in 0 until board.cols) put("c:$r,$c", 3)
                putAll(mirrors)
            }
            assertTrue(name, KinkonkanEngine.isComplete(p, all))
            assertEquals(name, 100.0, KinkonkanEngine.computeProgress(p, all), 1e-9)
            assertEquals(name, all, KinkonkanEngine.restoreUserValues(p, KinkonkanEngine.extractAnswer(p, all)))
            // Any part of the solution breaks nothing.
            for (k in 2..6) {
                val part = all.entries.filterIndexed { at, _ -> at % k != 0 }.associate { it.key to it.value }
                assertEquals(name, Broken(emptySet(), emptySet()), KinkonkanEngine.brokenClues(board, KinkonkanEngine.cells(board.rows, board.cols, part)))
            }
            for (key in mirrors.keys) assertFalse(name, KinkonkanEngine.isComplete(p, all - key))
        }
    }

    @Test
    fun acceptsThePrintedAnswerAndNothingShortOfIt() {
        assertTrue(KinkonkanEngine.solved(example, answer))
        for (r in 0..4) for (c in 0..4) {
            if (answer[r][c] == 0) continue
            for (other in listOf(0, 3 - answer[r][c])) {
                val cells = answer.map { it.copyOf() }.toTypedArray()
                cells[r][c] = other
                assertFalse(KinkonkanEngine.solved(example, cells))
            }
        }
    }

    @Test
    fun lightTurnsAtMirrorsOnBothFaces() {
        fun way(cells: Array<IntArray>, side: Side, i: Int) = KinkonkanEngine.traceLight(cells, Slot(side, i)).let { it.count to it.exit }
        assertEquals(0 to Slot(Side.BOTTOM, 1), way(empty, Side.TOP, 1))
        assertEquals(3 to Slot(Side.RIGHT, 4), way(answer, Side.TOP, 3))
        assertEquals(2 to Slot(Side.RIGHT, 1), way(answer, Side.RIGHT, 0))
    }

    @Test
    fun lightsEveryClueOncePerJoinedLetter() {
        val solved = KinkonkanEngine.clueLights(example, answer)
        assertEquals("ABCDEF".toList(), solved.map { it.letter }.sorted())
        assertTrue(solved.all { it.joined && !it.second })
        // Without mirrors nothing is joined; A1 below column 2 and D2 above it share one way.
        val bare = KinkonkanEngine.clueLights(example, empty)
        assertEquals(12, bare.size)
        assertTrue(bare.none { it.joined })
        assertEquals(3, bare.count { it.second })
        assertEquals(listOf(0, 0), KinkonkanEngine.clueLights(example, empty, 'E').map { it.count })
    }

    @Test
    fun errorsAreOnlyWhatDecidedCellsBreak() {
        fun broken(vararg at: Pair<String, Int>) = KinkonkanEngine.brokenClues(example, cells(*at))
        assertEquals(Broken(emptySet(), emptySet()), broken())
        assertEquals(setOf(0 to 0, 1 to 0), broken("0,0" to 1, "1,0" to 1).cells) // two in one room
        assertEquals(setOf(3 to 4, 4 to 4, 4 to 3), broken("3,4" to 3, "4,4" to 3, "4,3" to 3).cells) // dots only
        // F1 from the right meets the wrong mirror and leaves at the top, once those cells are settled.
        assertEquals(emptySet<Slot>(), broken("3,4" to 2, "2,4" to 3, "1,4" to 3).clues)
        assertEquals(setOf(Slot(Side.RIGHT, 3)), broken("3,4" to 2, "2,4" to 3, "1,4" to 3, "0,4" to 3).clues)
    }

    @Test
    fun progressCountsRoomsWithOneMirror() {
        val p = puzzle(KinkonkanEngine.canonOf(example))
        assertEquals(0.0, KinkonkanEngine.computeProgress(p, emptyMap()), 1e-9)
        assertEquals(100.0 / 7, KinkonkanEngine.computeProgress(p, mapOf("c:0,0" to 1, "c:1,0" to 1, "c:3,4" to 2)), 1e-9)
    }

    @Test
    fun tapsInTheMarginFindTheirClueSlot() {
        assertEquals(Slot(Side.TOP, 1), kinkonkanSlotAt(1.5f, -0.2f, 3, 4))
        assertEquals(Slot(Side.BOTTOM, 3), kinkonkanSlotAt(3.9f, 3.1f, 3, 4))
        assertEquals(Slot(Side.LEFT, 0), kinkonkanSlotAt(-0.1f, 0.1f, 3, 4))
        assertEquals(Slot(Side.RIGHT, 2), kinkonkanSlotAt(4.5f, 2.5f, 3, 4))
        assertNull(kinkonkanSlotAt(1.5f, 1.5f, 3, 4))
        assertNull(kinkonkanSlotAt(-0.5f, -0.5f, 3, 4))
    }
}
