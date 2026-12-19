package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.CalcSudokuAuthoring
import com.puzzleplatform.player.puzzle.CalcSudokuDraft
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import com.puzzleplatform.player.ui.board.CalcSudokuBoard
import com.puzzleplatform.player.ui.board.DigitBar

/**
 * Review body for a parsed calc sudoku, the Android analog of the web CalcSudokuEditor:
 * the player board laid out like the print, with every cell editable (tap a cell, then a
 * digit) and every gap tappable. Tapping a gap selects it and cycles its sign
 * (none -> < -> >, ∧ / ∨ between rows); with a gap selected the digit bar types its
 * number (digits append, so 1 then 6 is 16) and "−" turns it into a difference. A gap
 * holds a sign or a number, never both. Format problems and misread warnings are listed
 * above; clues with a format problem show red. The chips set the boxes.
 */
@Composable
fun CalcSudokuEditor(
    draft: CalcSudokuDraft,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    onChange: ((CalcSudokuDraft) -> CalcSudokuDraft) -> Unit,
) {
    var selectedGap by remember { mutableStateOf<Gap?>(null) }
    // Digits typed into the selected gap since it was selected.
    var typed by remember { mutableStateOf("") }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        val options = CalcSudokuAuthoring.boxOptions(draft.size)
        if (options.size > 1) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("${draft.size}x${draft.size} boxes:", style = MaterialTheme.typography.bodySmall)
                for (dims in options) {
                    FilterChip(
                        selected = draft.dims == dims,
                        onClick = { onChange { CalcSudokuAuthoring.setBoxes(it, dims) } },
                        label = { Text(if (dims.boxes) "${dims.roomWidth}×${dims.roomHeight}" else "None") },
                    )
                }
            }
        }
        for (problem in CalcSudokuAuthoring.problems(draft)) {
            Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
        CalcSudokuBoard(
            puzzle = CalcSudokuAuthoring.previewPuzzle(draft),
            userValues = draft.givens,
            liveValidate = true,
            selectedCell = selectedCell,
            onSelectCell = { cell ->
                selectedGap = null
                onSelectCell(cell)
            },
            onTapGap = { gap ->
                onSelectCell(null)
                selectedGap = gap
                typed = ""
                onChange { CalcSudokuAuthoring.cycleSign(it, gap) }
            },
            selectedGap = selectedGap,
            flaggedGaps = CalcSudokuAuthoring.problemGaps(draft),
        )
        Text(
            "Tap a cell to fix its digit. Tap the gap between two cells to select it and cycle its sign " +
                "(none → < → >, ∧ → ∨ between rows); then type a sum, or tap − for a difference.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        val gap = selectedGap
        if (selectedCell != null) {
            DigitBar(
                max = draft.size,
                onDigit = { digit -> onChange { CalcSudokuAuthoring.setGiven(it, selectedCell, digit) } },
                onClear = { onChange { CalcSudokuAuthoring.setGiven(it, selectedCell, null) } },
                onDismiss = { onSelectCell(null) },
            )
        } else if (gap != null) {
            fun apply(next: String) {
                typed = next
                val digits = next.removePrefix("-")
                val v = digits.toIntOrNull() ?: 0
                onChange { CalcSudokuAuthoring.setNumber(it, gap, if (next.startsWith("-")) -v else v) }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                val current = CalcSudokuAuthoring.numberAt(draft, gap)
                Text(
                    if (current == 0) "Gap: no number" else "Gap: ${if (current < 0) "−${-current}" else current}",
                    style = MaterialTheme.typography.bodySmall,
                )
                OutlinedButton(onClick = {
                    val digits = typed.removePrefix("-")
                    apply(if (typed.startsWith("-")) digits else "-$digits")
                }) { Text("−") }
            }
            DigitBar(
                max = 9,
                onDigit = { digit ->
                    val neg = typed.startsWith("-")
                    val digits = (typed.removePrefix("-") + digit).trimStart('0').takeLast(2)
                    apply((if (neg) "-" else "") + digits)
                },
                onClear = { apply("") },
                onDismiss = { selectedGap = null },
            )
        }
    }
}
