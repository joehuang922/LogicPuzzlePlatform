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
import com.puzzleplatform.player.puzzle.DotPlateAuthoring
import com.puzzleplatform.player.puzzle.DotPlateEngine
import com.puzzleplatform.player.ui.board.DotPlateBoard

/**
 * Review body for a parsed dot plate, the Android analog of the web DotPlateEditor: the
 * draft on the player [DotPlateBoard] with two modes. Dots: tap a grid point (the border
 * included) to toggle its dot. Lines: tap an edge to toggle a given line. The problems
 * list is above the board; the edge controls add or remove a row or column.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DotPlateEditor(
    draft: DotPlateEngine.Board,
    onChange: ((DotPlateEngine.Board) -> DotPlateEngine.Board) -> Unit,
) {
    var linesMode by remember { mutableStateOf(false) }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "${draft.rows} rows × ${draft.cols} columns",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        for (problem in DotPlateAuthoring.problems(draft)) {
            Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            FilterChip(selected = !linesMode, onClick = { linesMode = false }, label = { Text("Dots") })
            FilterChip(selected = linesMode, onClick = { linesMode = true }, label = { Text("Lines") })
        }

        if (draft.rows > 0 && draft.cols > 0) {
            DotPlateBoard(
                puzzle = DotPlateAuthoring.previewPuzzle(draft),
                userValues = emptyMap(),
                onCycleEdge = { _, _ -> },
                onEditPoint = if (linesMode) null else { row, col ->
                    onChange { DotPlateAuthoring.toggleDot(it, row, col) }
                },
                onEditEdge = if (!linesMode) null else { key ->
                    onChange { DotPlateAuthoring.toggleLine(it, key) }
                },
                problemPoints = DotPlateAuthoring.problemPoints(draft),
            )
        }

        Text(
            if (linesMode) "Tap an edge to draw or erase a given line." else "Tap a grid point to add or remove its dot.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        GridEdgeControls(
            onAddRow = { top -> onChange { DotPlateAuthoring.addRow(it, top) } },
            onAddCol = { left -> onChange { DotPlateAuthoring.addCol(it, left) } },
            onRemoveRow = { top -> onChange { DotPlateAuthoring.removeRow(it, top) } },
            onRemoveCol = { left -> onChange { DotPlateAuthoring.removeCol(it, left) } },
            canRemoveRow = draft.rows > 2,
            canRemoveCol = draft.cols > 2,
        )
    }
}
