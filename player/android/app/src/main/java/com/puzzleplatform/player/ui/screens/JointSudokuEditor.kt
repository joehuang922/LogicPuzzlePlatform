package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.JointSudokuAuthoring
import com.puzzleplatform.player.puzzle.JointSudokuDraft
import com.puzzleplatform.player.puzzle.JointSudokuEngine
import com.puzzleplatform.player.ui.board.DigitBar
import com.puzzleplatform.player.ui.board.JointSudokuBoard

/**
 * Review body for a parsed joint sudoku, the Android analog of the web
 * JointSudokuEditor: the player board laid out like the print, with every cell editable
 * (tap a cell, then a digit) and every gap tappable (toggles its joint). Givens that
 * repeat or break a joint show red (live validation is on), and the misread warnings are
 * listed above. The size comes from the photo; the buttons add or remove a row and a
 * column at the bottom / right (4x4 to 9x9).
 */
@Composable
fun JointSudokuEditor(
    draft: JointSudokuDraft,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    onChange: ((JointSudokuDraft) -> JointSudokuDraft) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("${draft.size}x${draft.size}", style = MaterialTheme.typography.bodySmall)
            OutlinedButton(
                onClick = { onSelectCell(null); onChange { JointSudokuAuthoring.resize(it, it.size - 1) } },
                enabled = draft.size > JointSudokuEngine.MIN_SIZE,
            ) { Text("− Row & column") }
            OutlinedButton(
                onClick = { onSelectCell(null); onChange { JointSudokuAuthoring.resize(it, it.size + 1) } },
                enabled = draft.size < JointSudokuEngine.MAX_SIZE,
            ) { Text("+ Row & column") }
        }
        for (problem in JointSudokuAuthoring.problems(draft)) {
            Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
        JointSudokuBoard(
            puzzle = JointSudokuAuthoring.previewPuzzle(draft),
            userValues = draft.givens,
            liveValidate = true,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onTapGap = { gap -> onChange { JointSudokuAuthoring.toggleJoint(it, gap) } },
        )
        Text(
            "Tap a cell to fix its digit. Tap the gap between two cells to add or remove its joint.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (selectedCell != null) {
            DigitBar(
                max = draft.size,
                onDigit = { digit -> onChange { JointSudokuAuthoring.setGiven(it, selectedCell, digit) } },
                onClear = { onChange { JointSudokuAuthoring.setGiven(it, selectedCell, null) } },
                onDismiss = { onSelectCell(null) },
            )
        }
    }
}
