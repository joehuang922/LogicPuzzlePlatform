package com.puzzleplatform.player.puzzle

import java.io.File
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class NumberSkeletonAuthoringTest {

    private fun doc(name: String) =
        Json.parseToJsonElement(File("../../../docs/number-skeleton/$name.canon.json").readText()) as JsonObject

    @Test
    fun samplesRoundTripThroughBoardDraftWithNoProblems() {
        for ((name, size) in listOf("number-skeleton-board-1" to (9 to 9), "number-skeleton-board-2" to (10 to 12))) {
            val canon = doc(name)
            val board = BoardDraft.fromCanon(AuthoringType.NUMBER_SKELETON, canon)
            assertEquals(BoardDraft(numberSkeleton = board.numberSkeleton), board)
            assertEquals(CanonBoard(canon, size.first, size.second), board.toCanon(AuthoringType.NUMBER_SKELETON))
            assertEquals(emptyList<String>(), board.problems(AuthoringType.NUMBER_SKELETON))
            assertEquals(69, NumberSkeletonAuthoring.previewPuzzle(board.numberSkeleton).puzzleType)
        }
    }

    @Test
    fun togglingABlockBlocksOnMismatchedSlots() {
        var d = NumberSkeletonAuthoring.draftFromCanon(doc("number-skeleton-board-1"))
        // Row 1 starts with three blocks; whitening (1,2) joins the down runs through column 2.
        d = NumberSkeletonAuthoring.toggleCell(d, col = 2, row = 1)
        assertEquals(1, d.cells[1][2])
        assertTrue(BoardDraft(numberSkeleton = d).formatProblems(AuthoringType.NUMBER_SKELETON).isNotEmpty())
        d = NumberSkeletonAuthoring.toggleCell(d, col = 2, row = 1)
        assertEquals(emptyList<String>(), NumberSkeletonAuthoring.formatProblems(d))
    }

    @Test
    fun numbersAndEdges() {
        var d = NumberSkeletonRules.Board(listOf(listOf(1, 1), listOf(0, 1)), emptyList())
        d = NumberSkeletonAuthoring.setNumbers(d, "12\n 2 5 \n")
        assertEquals(listOf("12", "25"), d.numbers)
        assertEquals(emptyList<String>(), NumberSkeletonAuthoring.problems(d))
        d = NumberSkeletonAuthoring.addRow(d, top = true)
        assertEquals(listOf(listOf(1, 1), listOf(1, 1), listOf(0, 1)), d.cells)
        d = NumberSkeletonAuthoring.addCol(d)
        assertEquals(listOf(1, 1, 1), d.cells[0])
        d = NumberSkeletonAuthoring.removeCol(d)
        d = NumberSkeletonAuthoring.removeRow(d, top = true)
        assertEquals(listOf(listOf(1, 1), listOf(0, 1)), d.cells)
        val one = NumberSkeletonRules.Board(listOf(listOf(1)), emptyList())
        assertEquals(one, NumberSkeletonAuthoring.removeRow(one))
    }
}
