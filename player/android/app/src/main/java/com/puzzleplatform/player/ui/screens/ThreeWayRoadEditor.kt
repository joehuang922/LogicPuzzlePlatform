package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.ThreeWayRoadAuthoring
import com.puzzleplatform.player.puzzle.ThreeWayRoadDraft
import com.puzzleplatform.player.ui.board.ThreeWayRoadBoard

/**
 * Review body for a parsed Three-way Road board, the Android analog of the web
 * ThreeWayRoadEditor: the draft on the player board, its problems, and one tap
 * interaction — a tap snaps to the nearest half-cell point: a cell centre toggles its ▽,
 * an edge midpoint or corner cycles its circle none -> white -> gray -> black. Rows and
 * columns are added or removed at any edge.
 */
@Composable
fun ThreeWayRoadEditor(
    draft: ThreeWayRoadDraft,
    onChange: ((ThreeWayRoadDraft) -> ThreeWayRoadDraft) -> Unit,
) {
    val format = ThreeWayRoadAuthoring.formatProblemCells(draft)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "${draft.rows} rows × ${draft.cols} columns, ${draft.triangles.size} triangles, ${draft.circles.size} circles",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (format.isNotEmpty()) {
            Text(
                "Fix before creating — triangles sit in cells and circles on grid lines, one per spot:",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.Medium,
                color = MaterialTheme.colorScheme.error,
            )
        }
        for (p in ThreeWayRoadAuthoring.problems(draft)) {
            Text(p, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
        if (draft.rows >= 2 && draft.cols >= 2) {
            ThreeWayRoadBoard(
                puzzle = ThreeWayRoadAuthoring.previewPuzzle(draft),
                userValues = emptyMap(),
                onTapCell = { _, _ -> },
                onTapPoint = { dr, dc -> onChange { ThreeWayRoadAuthoring.tap(it, dr, dc) } },
                problemCells = format.map { it.r to it.c }.toSet(),
            )
        }
        Text(
            "Tap a cell centre to toggle its ▽; an edge midpoint or corner to cycle its circle: none, white, gray, black.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        GridEdgeControls(
            onAddRow = { top -> onChange { ThreeWayRoadAuthoring.addRow(it, top) } },
            onAddCol = { left -> onChange { ThreeWayRoadAuthoring.addCol(it, left) } },
            onRemoveRow = { top -> onChange { ThreeWayRoadAuthoring.removeEdgeRow(it, top) } },
            onRemoveCol = { left -> onChange { ThreeWayRoadAuthoring.removeEdgeCol(it, left) } },
            canRemoveRow = draft.rows > 2,
            canRemoveCol = draft.cols > 2,
        )
    }
}
