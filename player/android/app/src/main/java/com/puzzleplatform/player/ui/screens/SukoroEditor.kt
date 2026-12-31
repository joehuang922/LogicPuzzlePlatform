package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.SukoroAuthoring
import com.puzzleplatform.player.puzzle.SukoroDraft
import com.puzzleplatform.player.puzzle.SukoroEngine
import com.puzzleplatform.player.ui.board.DigitBar
import com.puzzleplatform.player.ui.board.SukoroBoard

/**
 * Review body for a parsed sukoro, the Android analog of the web SukoroEditor:
 * the grid on the player board (tap a cell to select it), the problems list, and a
 * panel for the selected cell — set its given from the 1-4 bar or
 * delete its row/column (a parser's phantom line). The edge controls add a blank line for one the
 * parser missed. [selectedCell] is "col,row".
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SukoroEditor(
    draft: SukoroDraft,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    onChange: ((SukoroDraft) -> SukoroDraft) -> Unit,
) {
    val selected = selectedCell?.split(",")?.mapNotNull { it.toIntOrNull() }?.takeIf { it.size == 2 }
    val selCol = selected?.get(0)
    val selRow = selected?.get(1)
    val given = if (selCol != null && selRow != null) draft.cellAt(selCol, selRow) else null

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "${draft.rows} rows × ${draft.cols} columns",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        for (problem in SukoroAuthoring.problems(draft)) {
            Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }

        if (draft.rows > 0 && draft.cols > 0) {
            SukoroBoard(
                puzzle = SukoroAuthoring.previewPuzzle(draft),
                userValues = emptyMap(),
                selectedCell = selectedCell?.takeIf { given != null },
                onSelectCell = onSelectCell,
                editing = true,
                problemCells = SukoroAuthoring.problemCells(draft),
            )
        }

        if (given == null || selCol == null || selRow == null) {
            Text(
                "Tap a cell to edit it.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        } else {
            Text("Row ${selRow + 1}, column ${selCol + 1}", fontWeight = FontWeight.Medium)
            DigitBar(
                onDigit = { v -> onChange { SukoroAuthoring.setGiven(it, selCol, selRow, v) } },
                onClear = { onChange { SukoroAuthoring.setGiven(it, selCol, selRow, null) } },
                onDismiss = { onSelectCell(null) },
                max = SukoroEngine.MAX,
            )
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedButton(
                    onClick = {
                        onSelectCell(null)
                        onChange { SukoroAuthoring.removeRow(it, selRow) }
                    },
                    enabled = draft.rows > 1,
                ) { Text("Delete row ${selRow + 1}") }
                OutlinedButton(
                    onClick = {
                        onSelectCell(null)
                        onChange { SukoroAuthoring.removeCol(it, selCol) }
                    },
                    enabled = draft.cols > 1,
                ) { Text("Delete column ${selCol + 1}") }
            }
        }

        GridEdgeControls(
            onAddRow = { top -> onChange { SukoroAuthoring.addRow(it, top) } },
            onAddCol = { left -> onChange { SukoroAuthoring.addCol(it, left) } },
        )
    }
}
