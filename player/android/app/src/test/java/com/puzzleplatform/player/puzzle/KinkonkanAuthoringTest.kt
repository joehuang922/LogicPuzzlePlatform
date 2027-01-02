package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.puzzle.KinkonkanEngine.Board
import com.puzzleplatform.player.puzzle.KinkonkanEngine.Side
import com.puzzleplatform.player.puzzle.KinkonkanEngine.Slot
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class KinkonkanAuthoringTest {
    private val example = KINKONKAN_EXAMPLE

    private fun blank(rows: Int, cols: Int) = Board(
        List(rows - 1) { List(cols) { 0 } }, List(rows) { List(cols - 1) { 0 } },
        List(cols) { "" }, List(rows) { "" }, List(cols) { "" }, List(rows) { "" },
    )

    @Test
    fun samplesRoundTripThroughTheDraft() {
        for (i in 1..3) {
            // Unit tests run from the app module directory.
            val text = File("../../../docs/kinkonkan/board-kinkonkan-$i.canon.json").readText()
            val canon = Json.parseToJsonElement(text) as JsonObject
            val draft = BoardDraft.fromCanon(AuthoringType.KINKONKAN, canon)
            assertEquals(CanonBoard(canon, 8, 8), draft.toCanon(AuthoringType.KINKONKAN))
            assertEquals(emptyList<String>(), draft.problems(AuthoringType.KINKONKAN))
            assertEquals(emptyList<String>(), draft.formatProblems(AuthoringType.KINKONKAN))
        }
    }

    @Test
    fun cluesAreTypedAndWallsToggle() {
        assertEquals("B12", KinkonkanAuthoring.cleanClue(" b 123"))
        val d = KinkonkanAuthoring.setClue(example, Slot(Side.LEFT, 1), "c3")
        assertEquals(listOf("", "C3", "A1", "", ""), d.left)
        assertEquals(example, KinkonkanAuthoring.setClue(d, Slot(Side.LEFT, 1), "C1"))
        assertEquals("", KinkonkanAuthoring.setClue(example, Slot(Side.TOP, 1), "").top[1])
        assertEquals(1, KinkonkanAuthoring.toggleWall(example, "v:0,0").v[0][0])
    }

    @Test
    fun rowsAndColumnsComeAndGoWithTheirClues() {
        for (start in listOf(true, false)) {
            val taller = KinkonkanAuthoring.addRow(example, start)
            assertEquals(6 to 5, taller.rows to taller.cols)
            assertEquals(example.top, taller.top)
            assertEquals(emptyList<String>(), KinkonkanAuthoring.formatProblems(taller))
            assertEquals(example, KinkonkanAuthoring.removeEdgeRow(taller, start))
            val wider = KinkonkanAuthoring.addCol(example, start)
            assertEquals(5 to 6, wider.rows to wider.cols)
            assertEquals(emptyList<String>(), KinkonkanAuthoring.formatProblems(wider))
            assertEquals(example, KinkonkanAuthoring.removeEdgeCol(wider, start))
        }
        assertEquals(listOf("") + example.left, KinkonkanAuthoring.addRow(example, top = true).left)
    }

    @Test
    fun formatProblems() {
        assertEquals(emptyList<String>(), KinkonkanAuthoring.problems(example))
        fun left(vararg clues: String) = KinkonkanAuthoring.formatProblems(example.copy(left = clues.toList()))
        assertEquals(listOf("Clues on opposite sides differ in length"), left("B2"))
        assertEquals(listOf("Wall at R1C1 doesn't close off a room"), KinkonkanAuthoring.formatProblems(KinkonkanAuthoring.toggleWall(blank(2, 2), "h:0,0")))
        assertEquals(listOf("\"7\" left of row 5 isn't a letter and a number"), left("", "C1", "A1", "", "7"))
        assertEquals(listOf("Letter C appears once, not twice"), left("", "", "A1", "", ""))
        assertEquals(listOf("Letter A appears 3 times, not twice"), left("A1", "C1", "A1", "", ""))
        assertEquals(listOf("Letter C has two numbers, 1 and 3"), left("", "C3", "A1", "", ""))
    }

    @Test
    fun warnings() {
        assertEquals(listOf("No clues", "Only one room"), KinkonkanAuthoring.problems(blank(3, 3)))
        val swapped = Side.entries.fold(example) { d, side ->
            d.side(side).foldIndexed(d) { i, b, text -> KinkonkanAuthoring.setClue(b, Slot(side, i), text.replace("F", "H")) }
        }
        assertEquals(listOf("No clue uses F, G"), KinkonkanAuthoring.problems(swapped))
        assertEquals(listOf("No grid"), BoardDraft().problems(AuthoringType.KINKONKAN))
    }

    @Test
    fun typeIsListed() = assertEquals(AuthoringType.KINKONKAN, AuthoringType.forPuzzleType(78))
}
