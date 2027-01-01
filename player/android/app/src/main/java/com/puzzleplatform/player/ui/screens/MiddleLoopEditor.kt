package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.MiddleLoopAuthoring
import com.puzzleplatform.player.puzzle.MiddleLoopEngine
import com.puzzleplatform.player.ui.board.MiddleLoopBoard

/**
 * Review body for a parsed Middle Loop, the Android analog of the web MiddleLoopEditor: the
 * board with its dots on the player board, any problems, and a tap near a cell's centre or the
 * line between two cells that adds or removes the dot there. Rows and columns are added or
 * removed at the edges (see [MiddleLoopAuthoring]). Every edit goes straight to [onChange].
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun MiddleLoopEditor(
    draft: MiddleLoopEngine.Board,
    onChange: ((MiddleLoopEngine.Board) -> MiddleLoopEngine.Board) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "${draft.rows} rows × ${draft.cols} columns",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        for (problem in MiddleLoopAuthoring.problems(draft)) {
            Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }

        if (draft.rows > 0 && draft.cols > 0) {
            // The play input has nothing to write into here, so it's dropped.
            MiddleLoopBoard(
                puzzle = MiddleLoopAuthoring.previewPuzzle(draft),
                userValues = emptyMap(),
                onTapCell = { _, _ -> },
                onApplyChanges = {},
                onTapPlace = { dot -> onChange { MiddleLoopAuthoring.toggleDot(it, dot) } },
                problemDots = MiddleLoopAuthoring.formatProblemDots(draft).map { it.dot }.toSet(),
            )
        }
        Text(
            "Tap a cell's center or the line between two cells to add or remove a dot.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        GridEdgeControls(
            onAddRow = { top -> onChange { MiddleLoopAuthoring.addRow(it, top) } },
            onAddCol = { left -> onChange { MiddleLoopAuthoring.addCol(it, left) } },
            onRemoveRow = { top -> onChange { MiddleLoopAuthoring.removeEdgeRow(it, top) } },
            onRemoveCol = { left -> onChange { MiddleLoopAuthoring.removeEdgeCol(it, left) } },
            canRemoveRow = draft.rows > 2,
            canRemoveCol = draft.cols > 2,
        )
    }
}
