package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.puzzle.NonogramRepair.Check
import com.puzzleplatform.player.puzzle.NonogramRepair.LineId
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** Mirrors player/frontend/src/utils/parsedNonogramRepair.test.ts. */
class NonogramRepairTest {

    private val medium: NonogramDraft = run {
        val canon = Json.parseToJsonElement(File("../../../docs/nonogram/board-nonogram-medium.json").readText()) as JsonObject
        fun lines(key: String) = (canon[key] as JsonArray).map { l -> l.jsonArray.map { it.jsonPrimitive.int } }
        NonogramDraft(lines("rowClues"), lines("colClues"))
    }

    private fun withRow(d: NonogramDraft, r: Int, clue: List<Int>) =
        d.copy(rowClues = d.rowClues.mapIndexed { i, c -> if (i == r) clue else c })

    private fun withCol(d: NonogramDraft, c: Int, clue: List<Int>) =
        d.copy(colClues = d.colClues.mapIndexed { i, l -> if (i == c) clue else l })

    private fun List<Int>.replaceFirst(from: Int, to: Int) = toMutableList().also { it[indexOf(from)] = to }

    @Test
    fun `leaves a correctly read board alone`() {
        val (draft, check) = NonogramRepair.check(medium)
        assertEquals(Check.Clean, check)
        assertEquals(medium, draft)
    }

    @Test
    fun `fixes one misread digit`() {
        val c = medium.colClues.indexOfFirst { 3 in it }
        val parsed = withCol(medium, c, medium.colClues[c].replaceFirst(3, 8))
        val (draft, check) = NonogramRepair.check(parsed)
        assertTrue(check is Check.Fixed)
        assertEquals(listOf(LineId(false, c)), (check as Check.Fixed).fixes.map { it.id })
        assertTrue(check.complete)
        assertEquals(medium, draft)
    }

    @Test
    fun `stops with the options when more than one likely fix solves the board`() {
        // Row 1's 5 read as 6: setting row 1, row 2 or column 20 right each solves.
        val parsed = withRow(medium, 0, medium.rowClues[0].replaceFirst(5, 6))
        val (draft, check) = NonogramRepair.check(parsed)
        assertTrue(check is Check.Stuck)
        assertEquals(parsed, draft)
        assertTrue((check as Check.Stuck).options.any { it.id == LineId(true, 0) && it.to == medium.rowClues[0] })
    }

    @Test
    fun `fixes a dropped number`() {
        val c = medium.colClues.indexOfFirst { it.size >= 3 }
        val parsed = withCol(medium, c, medium.colClues[c].filterIndexed { k, _ -> k != 1 })
        val (draft, check) = NonogramRepair.check(parsed)
        assertTrue(check is Check.Fixed)
        assertEquals(medium, draft)
    }

    @Test
    fun `fixes two misreads, one in a row and one in a column`() {
        val r = medium.rowClues.indexOfFirst { 3 in it }
        val c = medium.colClues.indexOfFirst { 1 in it }
        val parsed = withCol(withRow(medium, r, medium.rowClues[r].replaceFirst(3, 8)), c, medium.colClues[c].replaceFirst(1, 7))
        val (draft, check) = NonogramRepair.check(parsed)
        assertTrue(check is Check.Fixed)
        assertEquals(medium, draft)
    }

    @Test
    fun `writes a blank line as 0`() {
        val d = NonogramDraft(listOf(listOf(1), listOf(0)), listOf(listOf(1), listOf(0)))
        assertEquals(listOf(0), NonogramRepair.setLine(d, LineId(false, 0), emptyList()).colClues[0])
        assertEquals("0", NonogramRepair.clueText(emptyList()))
        assertEquals("3 12", NonogramRepair.clueText(listOf(3, 12)))
    }
}
