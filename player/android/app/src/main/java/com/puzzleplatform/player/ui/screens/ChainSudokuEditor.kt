package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.ChainSudokuAuthoring
import com.puzzleplatform.player.puzzle.ChainSudokuDraft
import com.puzzleplatform.player.puzzle.ChainSudokuEngine
import com.puzzleplatform.player.ui.board.ChainSudokuBoard
import com.puzzleplatform.player.ui.board.DigitBar

/**
 * Review body for a parsed chain sudoku, the Android analog of the web ChainSudokuEditor:
 * the player board with the draft's links and every cell editable (tap a cell, then a
 * digit). Tapping a gap cycles its link: none -> black -> grey -> white; in a corner gap
 * the tap goes to the nearer diagonal. Links cycle freely; the three chain rules are
 * listed as format problems (they block creating the question) and their cells marked.
 * Repeated givens show red.
 */
@Composable
fun ChainSudokuEditor(
    draft: ChainSudokuDraft,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    onChange: ((ChainSudokuDraft) -> ChainSudokuDraft) -> Unit,
) {
    val formatProblems = ChainSudokuAuthoring.formatProblems(draft)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (formatProblems.isNotEmpty()) {
            Text(
                "Fix before creating — every cell must sit in one chain of ${draft.size} cells:",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.Medium,
                color = MaterialTheme.colorScheme.error,
            )
        }
        for (problem in ChainSudokuAuthoring.problems(draft)) {
            Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("${draft.size}×${draft.size}", style = MaterialTheme.typography.bodySmall)
            OutlinedButton(
                enabled = draft.size > ChainSudokuEngine.MIN_SIZE,
                onClick = {
                    onSelectCell(null)
                    onChange { ChainSudokuAuthoring.resize(it, it.size - 1) }
                },
            ) { Text("Smaller") }
            OutlinedButton(
                enabled = draft.size < ChainSudokuEngine.MAX_SIZE,
                onClick = {
                    onSelectCell(null)
                    onChange { ChainSudokuAuthoring.resize(it, it.size + 1) }
                },
            ) { Text("Larger") }
        }
        ChainSudokuBoard(
            puzzle = ChainSudokuAuthoring.previewPuzzle(draft),
            userValues = draft.givens,
            liveValidate = true,
            selectedCell = selectedCell,
            onSelectCell = onSelectCell,
            onTapLink = { slot -> onChange { ChainSudokuAuthoring.cycleLink(it, slot) } },
            markCells = ChainSudokuAuthoring.mixedCells(draft) + ChainSudokuAuthoring.looseCells(draft),
            chainSizes = ChainSudokuAuthoring.chainSizes(draft),
        )
        Text(
            "Tap a cell to fix its digit. Tap a gap to cycle its link: none → black → grey → white " +
                "(in a corner, the diagonal nearer your tap).",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (selectedCell != null) {
            DigitBar(
                max = draft.size,
                onDigit = { digit -> onChange { ChainSudokuAuthoring.setGiven(it, selectedCell, digit) } },
                onClear = { onChange { ChainSudokuAuthoring.setGiven(it, selectedCell, null) } },
                onDismiss = { onSelectCell(null) },
            )
        }
    }
}
