package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.FramedSudokuAuthoring
import com.puzzleplatform.player.puzzle.FramedSudokuDraft
import com.puzzleplatform.player.ui.board.DigitBar
import com.puzzleplatform.player.ui.board.FramedSudokuBoard
import com.puzzleplatform.player.ui.board.NumberPad

/**
 * Review body for a parsed framed sudoku, the Android analog of the web
 * FramedSudokuEditor: the player board with the draft's cages and every cell editable.
 * Mode chips: *Digits* (tap a cell, then a digit) and *Cages* (tap near a cell edge to
 * toggle the cage wall there, or a cell's middle to type its sum on the number pad).
 * Walls and sums change freely; cages without exactly one sum on their first cell, and
 * walls that close nothing off, are listed as format problems and block creating the
 * question. Misread warnings (repeats, unreachable sums, a total off 405) don't block.
 */
@Composable
fun FramedSudokuEditor(
    draft: FramedSudokuDraft,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    onChange: ((FramedSudokuDraft) -> FramedSudokuDraft) -> Unit,
) {
    var cagesMode by rememberSaveable { mutableStateOf(false) }
    // The cell whose sum is being typed (Cages mode).
    var sumCell by rememberSaveable { mutableStateOf<String?>(null) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        val formats = FramedSudokuAuthoring.formatProblems(draft)
        if (formats.isNotEmpty()) {
            Text(
                "Fix before creating:",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.Medium,
                color = MaterialTheme.colorScheme.error,
            )
            for (problem in formats) {
                Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
            }
        }
        val warnings = FramedSudokuAuthoring.warnings(draft)
        if (warnings.isNotEmpty()) {
            Text("Check for a misread:", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium)
            for (warning in warnings) Text(warning, style = MaterialTheme.typography.bodySmall)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            FilterChip(
                selected = !cagesMode,
                onClick = {
                    cagesMode = false
                    sumCell = null
                },
                label = { Text("Digits") },
            )
            FilterChip(
                selected = cagesMode,
                onClick = {
                    cagesMode = true
                    onSelectCell(null)
                },
                label = { Text("Cages") },
            )
        }
        FramedSudokuBoard(
            puzzle = FramedSudokuAuthoring.previewPuzzle(draft),
            userValues = draft.givens,
            liveValidate = true,
            selectedCell = if (cagesMode) sumCell else selectedCell,
            onSelectCell = onSelectCell,
            frames = FramedSudokuAuthoring.frames(draft),
            onTapEdge = if (!cagesMode) null else { fc, fr ->
                val edge = FramedSudokuAuthoring.edgeAt(fc, fr)
                if (edge != null) {
                    val (horizontal, row, col) = edge
                    onChange { FramedSudokuAuthoring.toggleWall(it, horizontal, row, col) }
                } else {
                    val key = "${fc.toInt().coerceIn(0, 8)},${fr.toInt().coerceIn(0, 8)}"
                    sumCell = if (sumCell == key) null else key
                }
            },
        )
        Text(
            if (cagesMode) "Tap near the line between two cells to toggle a cage wall, or a cell to type its sum."
            else "Tap a cell to fix its digit.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        val sumTarget = sumCell
        if (cagesMode && sumTarget != null) {
            NumberPad(
                onDigit = { digit -> onChange { FramedSudokuAuthoring.typeSumDigit(it, sumTarget, digit) } },
                onClear = { onChange { FramedSudokuAuthoring.clearSum(it, sumTarget) } },
                onDismiss = { sumCell = null },
            )
        } else if (selectedCell != null && !cagesMode) {
            DigitBar(
                onDigit = { digit -> onChange { FramedSudokuAuthoring.setGiven(it, selectedCell, digit) } },
                onClear = { onChange { FramedSudokuAuthoring.setGiven(it, selectedCell, null) } },
                onDismiss = { onSelectCell(null) },
            )
        }
    }
}
