package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.ChainBlockAuthoring
import com.puzzleplatform.player.puzzle.ChainBlockDraft
import com.puzzleplatform.player.ui.board.ChainBlockBoard

/**
 * Review body for a parsed chain block, the Android analog of the web ChainBlockEditor:
 * the clue grid on the player board (tap a cell to select it), the problems list, and a
 * panel for the selected cell — type its block size (blank for none) or set it to '?',
 * or delete its row/column (a parser's phantom line). The edge controls add a blank line
 * for one the parser missed. [selectedCell] is "col,row".
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ChainBlockEditor(
    draft: ChainBlockDraft,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    onChange: ((ChainBlockDraft) -> ChainBlockDraft) -> Unit,
) {
    val selected = selectedCell?.split(",")?.mapNotNull { it.toIntOrNull() }?.takeIf { it.size == 2 }
    val selCol = selected?.get(0)
    val selRow = selected?.get(1)
    val clue = if (selCol != null && selRow != null) draft.cellAt(selCol, selRow) else null

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "${draft.rows} rows × ${draft.cols} columns",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        for (problem in ChainBlockAuthoring.problems(draft)) {
            Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }

        if (draft.rows > 0 && draft.cols > 0) {
            ChainBlockBoard(
                puzzle = ChainBlockAuthoring.previewPuzzle(draft),
                userValues = emptyMap(),
                onTapCell = { col, row ->
                    val k = "$col,$row"
                    onSelectCell(if (selectedCell == k) null else k)
                },
                selectedCell = selectedCell?.takeIf { clue != null },
                problemCells = ChainBlockAuthoring.problemCells(draft),
            )
        }

        if (clue == null || selCol == null || selRow == null) {
            Text(
                "Tap a cell to edit it.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        } else {
            Text("Row ${selRow + 1}, column ${selCol + 1}", fontWeight = FontWeight.Medium)
            // Re-key per cell so each selection starts its field from that cell's clue.
            key(selCol, selRow) {
                ClueNumberField(
                    label = "Block size (blank for none)",
                    clue = clue.takeIf { it > 0 },
                    parse = ChainBlockAuthoring::parseClue,
                    onClue = { v -> onChange { ChainBlockAuthoring.setClue(it, selCol, selRow, v) } },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                FilterChip(
                    selected = clue == ChainBlockAuthoring.QUESTION,
                    onClick = {
                        val next = if (clue == ChainBlockAuthoring.QUESTION) null else ChainBlockAuthoring.QUESTION
                        onChange { ChainBlockAuthoring.setClue(it, selCol, selRow, next) }
                    },
                    label = { Text("? clue") },
                )
                OutlinedButton(
                    onClick = {
                        onSelectCell(null)
                        onChange { ChainBlockAuthoring.removeRow(it, selRow) }
                    },
                    enabled = draft.rows > 1,
                ) { Text("Delete row ${selRow + 1}") }
                OutlinedButton(
                    onClick = {
                        onSelectCell(null)
                        onChange { ChainBlockAuthoring.removeCol(it, selCol) }
                    },
                    enabled = draft.cols > 1,
                ) { Text("Delete column ${selCol + 1}") }
            }
        }

        GridEdgeControls(
            onAddRow = { top -> onChange { ChainBlockAuthoring.addRow(it, top) } },
            onAddCol = { left -> onChange { ChainBlockAuthoring.addCol(it, left) } },
        )
    }
}
