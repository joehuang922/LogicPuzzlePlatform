package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.StaringArrows2Authoring
import com.puzzleplatform.player.puzzle.StaringArrows2Engine
import com.puzzleplatform.player.ui.board.StaringArrows2Board

/**
 * Review body for a parsed Staring Arrows 2 board, the Android analog of the web
 * StaringArrows2Editor: the draft on the player [StaringArrows2Board], where a tap cycles
 * a cell white -> black -> 0 … 4 -> white. The problems list is above the board; the edge
 * controls add or remove a row or column.
 */
@Composable
fun StaringArrows2Editor(
    draft: StaringArrows2Engine.Board,
    onChange: ((StaringArrows2Engine.Board) -> StaringArrows2Engine.Board) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "${draft.rows} rows × ${draft.cols} columns",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        for (problem in StaringArrows2Authoring.problems(draft)) {
            Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }

        if (draft.rows > 0 && draft.cols > 0) {
            StaringArrows2Board(
                puzzle = StaringArrows2Authoring.previewPuzzle(draft),
                userValues = emptyMap(),
                onSetValues = {},
                onEditCell = { row, col -> onChange { StaringArrows2Authoring.cycleCell(it, row, col) } },
                problemCells = StaringArrows2Authoring.problemCells(draft),
            )
        }

        Text(
            "Tap a cell to cycle it: white → black → 0 → 1 → 2 → 3 → 4 → white.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        GridEdgeControls(
            onAddRow = { top -> onChange { StaringArrows2Authoring.addRow(it, top) } },
            onAddCol = { left -> onChange { StaringArrows2Authoring.addCol(it, left) } },
            onRemoveRow = { top -> onChange { StaringArrows2Authoring.removeRow(it, top) } },
            onRemoveCol = { left -> onChange { StaringArrows2Authoring.removeCol(it, left) } },
            canRemoveRow = draft.rows > 2,
            canRemoveCol = draft.cols > 2,
        )
    }
}
