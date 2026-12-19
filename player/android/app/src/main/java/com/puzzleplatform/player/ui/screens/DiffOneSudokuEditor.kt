package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.DiffOneSudokuAuthoring
import com.puzzleplatform.player.puzzle.DiffOneSudokuDraft
import com.puzzleplatform.player.ui.board.DiffOneSudokuBoard
import com.puzzleplatform.player.ui.board.DigitBar

/**
 * Review body for a parsed diff-1 sudoku, the Android analog of the web
 * DiffOneSudokuEditor: the player board with every cell editable (tap a cell, then a
 * digit) and every interior edge tappable (a tap near an edge toggles its double line).
 * Givens that repeat or break their edge show red (live validation is on), and the
 * misread warnings are listed above. Always 9x9: no size buttons.
 */
@Composable
fun DiffOneSudokuEditor(
    draft: DiffOneSudokuDraft,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    onChange: ((DiffOneSudokuDraft) -> DiffOneSudokuDraft) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        for (problem in DiffOneSudokuAuthoring.problems(draft)) {
            Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
        DiffOneSudokuBoard(
            puzzle = DiffOneSudokuAuthoring.previewPuzzle(draft),
            userValues = draft.givens,
            liveValidate = true,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onTapLine = { gap -> onSelectCell(null); onChange { DiffOneSudokuAuthoring.toggleLine(it, gap) } },
        )
        Text(
            "Tap a cell to fix its digit. Tap near the edge between two cells to add or remove its double line.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (selectedCell != null) {
            DigitBar(
                onDigit = { digit -> onChange { DiffOneSudokuAuthoring.setGiven(it, selectedCell, digit) } },
                onClear = { onChange { DiffOneSudokuAuthoring.setGiven(it, selectedCell, null) } },
                onDismiss = { onSelectCell(null) },
            )
        }
    }
}
