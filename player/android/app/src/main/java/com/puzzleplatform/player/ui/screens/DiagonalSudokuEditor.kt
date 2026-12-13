package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.DiagonalSudokuAuthoring
import com.puzzleplatform.player.puzzle.DiagonalSudokuDraft
import com.puzzleplatform.player.ui.board.DiagonalSudokuBoard
import com.puzzleplatform.player.ui.board.DigitBar

/**
 * Review body for a parsed diagonal sudoku, the Android analog of the web
 * DiagonalSudokuEditor: the player board (dotted diagonals) with every cell editable.
 * Tap a cell, then a digit. No format problems; repeated givens show red.
 */
@Composable
fun DiagonalSudokuEditor(
    draft: DiagonalSudokuDraft,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    onChange: ((DiagonalSudokuDraft) -> DiagonalSudokuDraft) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        for (problem in DiagonalSudokuAuthoring.problems(draft)) {
            Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
        DiagonalSudokuBoard(
            puzzle = DiagonalSudokuAuthoring.previewPuzzle(draft),
            userValues = draft.givens,
            liveValidate = true,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
        )
        Text(
            "Tap a cell to fix its digit.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (selectedCell != null) {
            DigitBar(
                onDigit = { digit -> onChange { DiagonalSudokuAuthoring.setGiven(it, selectedCell, digit) } },
                onClear = { onChange { DiagonalSudokuAuthoring.setGiven(it, selectedCell, null) } },
                onDismiss = { onSelectCell(null) },
            )
        }
    }
}
