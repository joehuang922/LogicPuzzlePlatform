package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.puzzle.ColorNonogramEngine.Board
import com.puzzleplatform.player.puzzle.ColorNonogramEngine.Run
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class ColorNonogramAuthoringTest {

    private val canon = Json.parseToJsonElement(
        File("../../../docs/color-nonogram/board-color-nonogram-1.canon.json").readText(),
    ) as JsonObject

    // red red blue / blue . red
    private val small = Board(
        listOf("red", "blue"),
        listOf(listOf(Run(2, 1), Run(1, 2)), listOf(Run(1, 2), Run(1, 1))),
        listOf(listOf(Run(1, 1), Run(1, 2)), listOf(Run(1, 1)), listOf(Run(1, 2), Run(1, 1))),
    )

    @Test
    fun sample_roundTripsThroughTheDraft() {
        val board = BoardDraft.fromCanon(AuthoringType.COLOR_NONOGRAM, canon)
        assertEquals(CanonBoard(canon, 25, 25), board.toCanon(AuthoringType.COLOR_NONOGRAM))
        assertEquals(emptyList<String>(), board.problems(AuthoringType.COLOR_NONOGRAM))
        assertEquals(71, ColorNonogramAuthoring.previewPuzzle(board.colorNonogram).puzzleType)
    }

    @Test
    fun clueText_roundTripsAndGrowsThePalette() {
        val draft = ColorNonogramAuthoring.draftFromCanon(canon)
        for (clue in draft.rowClues + draft.colClues) {
            assertEquals(clue to draft.palette, ColorNonogramAuthoring.parseClueText(ColorNonogramAuthoring.formatClue(clue, draft), draft.palette))
        }
        assertEquals(
            listOf(Run(3, 1), Run(12, 2)) to listOf("red", "black"),
            ColorNonogramAuthoring.parseClueText("3 R, 12k", listOf("red")),
        )
        assertEquals(emptyList<Run>() to listOf("red"), ColorNonogramAuthoring.parseClueText(" ", listOf("red")))
        assertEquals(emptyList<Run>() to listOf("red"), ColorNonogramAuthoring.parseClueText("0", listOf("red")))
        for (text in listOf("3", "r3", "0r", "3z", "3r2")) assertNull(text, ColorNonogramAuthoring.parseClueText(text, listOf("red")))
        assertNull(ColorNonogramAuthoring.parseClueText("1a", ColorNonogramEngine.INKS.take(8).map { it.name }))
    }

    @Test
    fun edits() {
        assertSame(small, ColorNonogramAuthoring.setClue(small, true, 0, "2"))
        val green = ColorNonogramAuthoring.setClue(small, false, 1, "1g")
        assertEquals(listOf("red", "blue", "green"), green.palette)
        assertEquals(listOf(Run(1, 3)), green.colClues[1])
        val taller = ColorNonogramAuthoring.addLine(small, isRow = true, atStart = true)
        assertEquals(3, taller.rows)
        assertEquals(small, ColorNonogramAuthoring.removeLine(taller, true, 0))
        assertSame(small, ColorNonogramAuthoring.removeColor(small, 1))
        val wide = Board(listOf("green", "red"), listOf(listOf(Run(1, 2))), listOf(listOf(Run(1, 2))))
        assertEquals(Board(listOf("red"), listOf(listOf(Run(1, 1))), listOf(listOf(Run(1, 1)))), ColorNonogramAuthoring.removeColor(wide, 1))
        assertEquals(listOf("blue", "red"), ColorNonogramAuthoring.renameColor(small, 1, "blue").palette)
    }

    @Test
    fun problems_matchTheWeb() {
        assertEquals(emptyList<String>(), ColorNonogramAuthoring.problems(small))
        assertEquals(
            listOf(
                "Row 1 needs 4 cells but has 3.",
                "The rows have 4 red cells but the columns have 3.",
                "The rows have 1 blue cells but the columns have 2.",
            ),
            ColorNonogramAuthoring.formatProblems(ColorNonogramAuthoring.setClue(small, true, 0, "2r 1r")),
        )
        assertTrue("Row 1 uses a color that isn't in the palette." in ColorNonogramAuthoring.formatProblems(small.copy(palette = listOf("red"))))
        val spare = small.copy(palette = small.palette + "green")
        assertEquals(emptyList<String>(), ColorNonogramAuthoring.formatProblems(spare))
        assertEquals(listOf("No clue uses green."), ColorNonogramAuthoring.problems(spare))
    }
}
