package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mirrors frontend/src/components/numberSkeletonRules.test.ts. */
class NumberSkeletonEngineTest {

    // The rules page example (doc) and its printed answer.
    private val canon = """{"cells":[[1,1,0,0,1],[0,1,1,1,1],[1,0,1,0,1],[1,1,1,1,0],[1,0,0,1,1]],""" +
        """"numbers":["15","35","51","53","153","315","513","1353","5315"]}"""
    private val solution = listOf("51##1", "#5315", "5#1#3", "1353#", "3##53")
    private val puzzle = Puzzle(
        id = "nansuke",
        puzzleType = 69,
        puzzleTypeName = "number-skeleton",
        puzzleTypeJpLabel = "ナンスケ",
        difficulty = 1,
        canonRepr = Json.parseToJsonElement(canon) as JsonObject,
    )
    private val board = NumberSkeletonEngine.parse(puzzle)
    private val slots = NumberSkeletonRules.findSlots(board.cells)

    // The doc's answer: slot index -> number index, slots across first then down.
    private val solved = mapOf(0 to 2, 1 to 8, 2 to 7, 3 to 3, 4 to 0, 5 to 4, 6 to 5, 7 to 6, 8 to 1)
    private val values = solved.entries.associate { (s, n) -> "p:$s" to n + 1 }

    @Test
    fun numbersSlotsAcrossFirstThenDown() {
        assertEquals(
            listOf("a00:2", "a11:4", "a30:4", "a43:2", "d01:2", "d04:3", "d12:3", "d20:3", "d33:2"),
            slots.map { "${it.dir.json[0]}${it.r}${it.c}:${it.length}" },
        )
    }

    @Test
    fun solvesTheExample() {
        assertTrue(NumberSkeletonEngine.isComplete(puzzle, values))
        assertEquals(100.0, NumberSkeletonEngine.computeProgress(puzzle, values), 1e-9)
        assertEquals(
            solution,
            NumberSkeletonRules.grid(board, slots, solved).map { row -> row.joinToString("") { it.ifEmpty { "#" } } },
        )
    }

    @Test
    fun offersOnlyUnusedNumbersThatFit() {
        // 5315 across row 1 puts 5 at (1,1): the down slot at (0,1) wants ?5.
        val placed = mapOf(1 to 8)
        val down01 = slots.first { it.dir == SkeletonRules.Dir.DOWN && it.r == 0 && it.c == 1 }
        assertEquals(listOf("15", "35"), NumberSkeletonRules.candidates(board, slots, placed, down01).map { board.numbers[it] })
        assertEquals(listOf("1353", "5315"), NumberSkeletonRules.candidates(board, slots, placed, slots[1]).map { board.numbers[it] })
        assertEquals(4, NumberSkeletonRules.filledCells(board, slots, placed))
    }

    @Test
    fun rejectsAClashOrAMissingNumber() {
        assertFalse(NumberSkeletonEngine.isComplete(puzzle, values + ("p:0" to 4)))
        assertFalse(NumberSkeletonEngine.isComplete(puzzle, values - "p:8"))
        // 17 white cells; the across numbers alone cover 12.
        val across = mapOf("p:0" to 3, "p:1" to 9, "p:2" to 8, "p:3" to 4)
        assertEquals(1200.0 / 17, NumberSkeletonEngine.computeProgress(puzzle, across), 1e-9)
    }

    @Test
    fun answerRoundTrips() {
        val answer = NumberSkeletonEngine.extractAnswer(puzzle, mapOf("p:0" to 3, "p:4" to 1))
        assertEquals(
            """{"placements":[{"number":2,"r":0,"c":0,"dir":"across"},{"number":0,"r":0,"c":1,"dir":"down"}]}""",
            answer.toString(),
        )
        assertEquals(mapOf("p:0" to 3, "p:4" to 1), NumberSkeletonEngine.restoreUserValues(puzzle, answer))
        assertEquals(values, NumberSkeletonEngine.restoreUserValues(puzzle, NumberSkeletonEngine.extractAnswer(puzzle, values)))
    }

    @Test
    fun listsFormatProblemsAndWarnings() {
        assertEquals(emptyList<String>(), NumberSkeletonRules.formatProblems(board))
        val bad = NumberSkeletonRules.Board(listOf(listOf(1, 1, 0), listOf(0, 0, 0), listOf(0, 0, 1)), listOf("1x", "7", "12"))
        assertEquals(
            listOf(
                "Number 1 \"1x\" must be digits only",
                "Number 2 \"7\" is under 2 digits",
                "0 slots of length 1 but 1 number of 1 digit",
                "1 slot of length 2 but 2 numbers of 2 digits",
            ),
            NumberSkeletonRules.formatProblems(bad),
        )
        assertEquals(listOf("R3C3 is a white cell in no slot"), NumberSkeletonRules.warnings(bad))
        assertEquals(listOf("12", "456"), NumberSkeletonRules.parseNumberLines(" 12 \n\n4 5 6\n"))
    }
}
