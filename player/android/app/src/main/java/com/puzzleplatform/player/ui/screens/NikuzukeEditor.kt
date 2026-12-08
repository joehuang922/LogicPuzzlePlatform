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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.NikuzukeAuthoring
import com.puzzleplatform.player.puzzle.NikuzukeEngine
import com.puzzleplatform.player.ui.board.NikuzukeBoard

/**
 * Review body for a parsed nikuzuke, the Android analog of the web NikuzukeEditor: the
 * board on the player [NikuzukeBoard] with two modes. Clues: tap a cell to select it, then
 * type its number (blank for none) or delete its row/column (a parser's phantom line).
 * Skeletons: drag from a cell centre to an 8-neighbour to toggle the segment between them.
 * The problems list is above the board; the edge controls add a blank line the parser
 * missed. [selectedCell] is "col,row".
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun NikuzukeEditor(
    draft: NikuzukeEngine.Board,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    onChange: ((NikuzukeEngine.Board) -> NikuzukeEngine.Board) -> Unit,
) {
    var skeletonMode by remember { mutableStateOf(false) }
    val selected = selectedCell?.split(",")?.mapNotNull { it.toIntOrNull() }?.takeIf { it.size == 2 }
    val selCol = selected?.get(0)
    val selRow = selected?.get(1)
    val inBoard = selCol != null && selRow != null && selRow in 0 until draft.rows && selCol in 0 until draft.cols

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "${draft.rows} rows × ${draft.cols} columns",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        for (problem in NikuzukeAuthoring.problems(draft)) {
            Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            FilterChip(selected = !skeletonMode, onClick = { skeletonMode = false }, label = { Text("Clues") })
            FilterChip(
                selected = skeletonMode,
                onClick = {
                    skeletonMode = true
                    onSelectCell(null)
                },
                label = { Text("Skeletons") },
            )
        }

        if (draft.rows > 0 && draft.cols > 0) {
            NikuzukeBoard(
                puzzle = NikuzukeAuthoring.previewPuzzle(draft),
                userValues = emptyMap(),
                onSetEdge = null,
                onTapCell = if (skeletonMode) null else { col, row ->
                    val k = "$col,$row"
                    onSelectCell(if (selectedCell == k) null else k)
                },
                onToggleSegment = if (!skeletonMode) null else { a, b ->
                    onChange { NikuzukeAuthoring.toggleSegment(it, a, b) }
                },
                selectedCell = selectedCell?.takeIf { inBoard && !skeletonMode },
                problemCells = NikuzukeAuthoring.problemCells(draft),
            )
        }

        if (skeletonMode) {
            Text(
                "Drag from a cell centre to a neighbouring cell (diagonals too) to draw or erase a segment.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        } else if (!inBoard || selCol == null || selRow == null) {
            Text(
                "Tap a cell to edit it.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        } else {
            Text("Row ${selRow + 1}, column ${selCol + 1}", fontWeight = FontWeight.Medium)
            key(selCol, selRow) {
                ClueNumberField(
                    label = "Block size (blank for none)",
                    clue = draft.clueAt(selRow, selCol).takeIf { it > 0 },
                    parse = NikuzukeAuthoring::parseClue,
                    onClue = { v -> onChange { NikuzukeAuthoring.setClue(it, selCol, selRow, v) } },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedButton(
                    onClick = {
                        onSelectCell(null)
                        onChange { NikuzukeAuthoring.removeRow(it, selRow) }
                    },
                    enabled = draft.rows > 1,
                ) { Text("Delete row ${selRow + 1}") }
                OutlinedButton(
                    onClick = {
                        onSelectCell(null)
                        onChange { NikuzukeAuthoring.removeCol(it, selCol) }
                    },
                    enabled = draft.cols > 1,
                ) { Text("Delete column ${selCol + 1}") }
            }
        }

        GridEdgeControls(
            onAddRow = { top -> onChange { NikuzukeAuthoring.addRow(it, top) } },
            onAddCol = { left -> onChange { NikuzukeAuthoring.addCol(it, left) } },
        )
    }
}
