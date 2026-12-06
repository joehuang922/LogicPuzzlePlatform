package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.UnequalSudokuAuthoring
import com.puzzleplatform.player.puzzle.UnequalSudokuDraft
import com.puzzleplatform.player.ui.board.DigitBar
import com.puzzleplatform.player.ui.board.UnequalSudokuBoard

/**
 * Review body for a parsed unequal sudoku, the Android analog of the web
 * UnequalSudokuEditor: the player board laid out like the print, with every cell
 * editable (tap a cell, then a digit) and every gap tappable (cycles its sign
 * none -> < -> > -> none, ∧ / ∨ in vertical gaps). Givens that repeat a digit or break
 * a sign show red (live validation is on), and the misread warnings are listed above.
 * The board's size comes from the photo; the chips set its boxes (the parser reads a 9x9
 * as 3x3 boxes and a smaller mini as boxless, so a boxed mini is fixed here).
 */
@Composable
fun UnequalSudokuEditor(
    draft: UnequalSudokuDraft,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    onChange: ((UnequalSudokuDraft) -> UnequalSudokuDraft) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        val options = UnequalSudokuAuthoring.boxOptions(draft.size)
        if (options.size > 1) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("${draft.size}x${draft.size} boxes:", style = MaterialTheme.typography.bodySmall)
                for (dims in options) {
                    FilterChip(
                        selected = draft.dims == dims,
                        onClick = { onChange { UnequalSudokuAuthoring.setBoxes(it, dims) } },
                        label = { Text(if (dims.boxes) "${dims.roomWidth}×${dims.roomHeight}" else "None") },
                    )
                }
            }
        }
        for (problem in UnequalSudokuAuthoring.problems(draft)) {
            Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
        UnequalSudokuBoard(
            puzzle = UnequalSudokuAuthoring.previewPuzzle(draft),
            userValues = draft.givens,
            liveValidate = true,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onTapGap = { gap -> onChange { UnequalSudokuAuthoring.cycleSign(it, gap) } },
        )
        Text(
            "Tap a cell to fix its digit. Tap the gap between two cells to cycle its sign: " +
                "none → < → > (∧ → ∨ between rows).",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (selectedCell != null) {
            DigitBar(
                max = draft.size,
                onDigit = { digit -> onChange { UnequalSudokuAuthoring.setGiven(it, selectedCell, digit) } },
                onClear = { onChange { UnequalSudokuAuthoring.setGiven(it, selectedCell, null) } },
                onDismiss = { onSelectCell(null) },
            )
        }
    }
}
