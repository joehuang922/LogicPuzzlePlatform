package com.puzzleplatform.player.ui.screens

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class RemainingStretchTest {
    private fun puzzles(n: Int) = (1..n).map {
        Puzzle(id = "p$it", puzzleType = 1, puzzleTypeName = "sudoku", puzzleTypeJpLabel = "数独",
            difficulty = 1, canonRepr = JsonObject(emptyMap()))
    }
    private fun solvedAllBut(ps: List<Puzzle>, left: Int) = ps.dropLast(left).map { it.id }.toSet()

    @Test
    fun smallBookShowsOnceTenOrFewerLeft() {
        val ps = puzzles(30)
        assertNull(remainingStretch(ps, solvedAllBut(ps, 11), emptySet()))
        assertEquals(10, remainingStretch(ps, solvedAllBut(ps, 10), emptySet())?.size)
    }

    @Test
    fun bigBookShowsAtNinetyPercent() {
        val ps = puzzles(300)
        assertNull(remainingStretch(ps, solvedAllBut(ps, 31), emptySet()))
        assertEquals(30, remainingStretch(ps, solvedAllBut(ps, 30), emptySet())?.size)
    }

    @Test
    fun finishedBookShowsNothingAndTriedComeFirst() {
        val ps = puzzles(5)
        assertNull(remainingStretch(ps, ps.map { it.id }.toSet(), emptySet()))
        val left = remainingStretch(ps, setOf("p1"), attemptedIds = setOf("p4"))!!
        assertEquals(listOf("p4", "p2", "p3", "p5"), left.map { it.id })
    }
}
