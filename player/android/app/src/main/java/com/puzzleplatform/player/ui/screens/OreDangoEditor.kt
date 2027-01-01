package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.OreDangoAuthoring
import com.puzzleplatform.player.puzzle.OreDangoEngine
import com.puzzleplatform.player.ui.board.OreDangoBoard

/**
 * Review body for a parsed ore dango, the Android analog of the web OreDangoEditor: the
 * draft on the player [OreDangoBoard] with two modes. Circles: tap a point to cycle empty
 * -> circle -> 0..9 -> empty. Lines: drag from one point to another (across, down or
 * 45°) to add or remove the line between them; one that ends on an empty point bends there. The problems list is above the board; the
 * edge controls add or remove a row or column.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OreDangoEditor(
    draft: OreDangoEngine.Board,
    onChange: ((OreDangoEngine.Board) -> OreDangoEngine.Board) -> Unit,
) {
    var linesMode by remember { mutableStateOf(false) }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "${draft.rows} rows × ${draft.cols} columns",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        for (problem in OreDangoAuthoring.problems(draft)) {
            Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            FilterChip(selected = !linesMode, onClick = { linesMode = false }, label = { Text("Circles") })
            FilterChip(selected = linesMode, onClick = { linesMode = true }, label = { Text("Lines") })
        }

        if (draft.rows > 0 && draft.cols > 0) {
            OreDangoBoard(
                puzzle = OreDangoAuthoring.previewPuzzle(draft),
                userValues = emptyMap(),
                onTapCell = if (linesMode) null else { col, row ->
                    onChange { OreDangoAuthoring.cyclePoint(it, row, col) }
                },
                onToggleLink = if (!linesMode) null else { a, b ->
                    onChange { OreDangoAuthoring.toggleLink(it, a, b) }
                },
                showEmptyPoints = true,
                problemCells = OreDangoAuthoring.problemCells(draft),
            )
        }

        Text(
            if (linesMode) {
                "Drag from a circle to another along a row, a column or a 45° diagonal to draw or erase the line. " +
                    "To bend a line, drag to the empty point, then from there to the next circle."
            } else {
                "Tap a point to cycle: empty → circle → 0 … 9 → empty."
            },
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        GridEdgeControls(
            onAddRow = { top -> onChange { OreDangoAuthoring.addRow(it, top) } },
            onAddCol = { left -> onChange { OreDangoAuthoring.addCol(it, left) } },
            onRemoveRow = { top -> onChange { OreDangoAuthoring.removeRow(it, if (top) 0 else it.rows - 1) } },
            onRemoveCol = { left -> onChange { OreDangoAuthoring.removeCol(it, if (left) 0 else it.cols - 1) } },
            canRemoveRow = draft.rows > 2,
            canRemoveCol = draft.cols > 2,
        )
    }
}
