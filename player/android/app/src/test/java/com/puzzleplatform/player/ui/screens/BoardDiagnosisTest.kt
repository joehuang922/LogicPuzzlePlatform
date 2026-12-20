package com.puzzleplatform.player.ui.screens

import com.puzzleplatform.player.data.model.Diagnosis
import com.puzzleplatform.player.data.model.DiagnosisCell
import com.puzzleplatform.player.data.model.DiagnosisSuspect
import com.puzzleplatform.player.puzzle.AuthoringType
import com.puzzleplatform.player.puzzle.BoardDraft
import com.puzzleplatform.player.puzzle.YajilinDraft
import com.puzzleplatform.player.puzzle.YajilinEngine.Clue
import com.puzzleplatform.player.puzzle.YajilinEngine.Dir
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BoardDiagnosisTest {

    private fun fit(dir: String, num: Int) = buildJsonObject {
        put("dir", JsonPrimitive(dir))
        put("num", JsonPrimitive(num))
    }

    @Test
    fun marksSuspectsAsColRowKeys() {
        val state = DiagnosisState.Done(
            Diagnosis(
                suspects = listOf(DiagnosisSuspect(row = 17, col = 31)),
                conflict = listOf(DiagnosisCell(17, 31), DiagnosisCell(2, 5)),
            ),
        )
        assertEquals(setOf("31,17"), state.markedCells())
    }

    @Test
    fun marksTheConflictWhenNoSingleSuspect() {
        val state = DiagnosisState.Done(Diagnosis(conflict = listOf(DiagnosisCell(2, 5), DiagnosisCell(4, 0))))
        assertEquals(setOf("5,2", "0,4"), state.markedCells())
    }

    @Test
    fun marksNothingWhileRunningOrWithoutDiagnosis() {
        assertTrue(DiagnosisState.Running.markedCells().isEmpty())
        assertTrue((null as DiagnosisState?).markedCells().isEmpty())
    }

    @Test
    fun yajilinFitRewritesDirectionAndCount() {
        val cells: List<List<Clue?>> = listOf(listOf(null, Clue(Dir.RIGHT, 2), null))
        val board = BoardDraft(yajilin = YajilinDraft(cells = cells))

        assertEquals("←1", fitLabel(AuthoringType.YAJILIN, fit("left", 1)))
        val fixed = applyFit(AuthoringType.YAJILIN, board, col = 1, row = 0, fit = fit("left", 1))!!
        assertEquals(Clue(Dir.LEFT, 1), fixed.yajilin.cellAt(1, 0))
    }

    @Test
    fun unknownFitShapesAreIgnored() {
        assertNull(fitLabel(AuthoringType.YAJILIN, buildJsonObject { put("value", JsonPrimitive(3)) }))
        assertNull(fitLabel(AuthoringType.SUDOKU, fit("left", 1)))
    }
}
