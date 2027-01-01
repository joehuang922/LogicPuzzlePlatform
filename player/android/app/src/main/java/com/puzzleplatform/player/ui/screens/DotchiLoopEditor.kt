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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.CountryRoadEngine
import com.puzzleplatform.player.puzzle.DotchiLoopAuthoring
import com.puzzleplatform.player.ui.board.DotchiLoopBoard
import com.puzzleplatform.player.ui.board.wallKeyAt
import kotlin.math.floor

private enum class DotchiLoopMode { CIRCLES, WALLS }

/**
 * Review body for a parsed Dotchi Loop board, the Android analog of the web DotchiLoopEditor:
 * the draft on the player board, its problems (also framed on the board), and two modes —
 * Circles (a tap cycles the cell none -> white -> black -> none) and Walls (a tap snaps to the
 * nearest interior edge and toggles its wall). Rows and columns are added or removed at any edge. Edits never refuse a layout; format problems
 * are listed and block creating.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DotchiLoopEditor(
    draft: CountryRoadEngine.Board,
    onChange: ((CountryRoadEngine.Board) -> CountryRoadEngine.Board) -> Unit,
) {
    var mode by remember { mutableStateOf(DotchiLoopMode.CIRCLES) }
    val format = DotchiLoopAuthoring.formatProblemCells(draft)
    val warnings = if (format.isEmpty()) DotchiLoopAuthoring.warningCells(draft) else emptyList()

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "${draft.rows} rows × ${draft.cols} columns, ${CountryRoadEngine.rooms(draft).second} rooms, " +
                "${draft.cells.sumOf { row -> row.count { it > 0 } }} circles",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (format.isNotEmpty()) {
            Text(
                "Fix before creating — walls close off rooms:",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.Medium,
                color = MaterialTheme.colorScheme.error,
            )
        }
        for (p in DotchiLoopAuthoring.problems(draft)) {
            Text(p, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }

        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            for ((m, label) in listOf(DotchiLoopMode.CIRCLES to "Circles", DotchiLoopMode.WALLS to "Walls")) {
                FilterChip(selected = mode == m, onClick = { mode = m }, label = { Text(label) })
            }
        }

        if (draft.rows >= 2 && draft.cols >= 2) {
            DotchiLoopBoard(
                puzzle = DotchiLoopAuthoring.previewPuzzle(draft),
                userValues = emptyMap(),
                onTapCell = { _, _ -> },
                onApplyChanges = {},
                onEditTap = { x, y ->
                    when (mode) {
                        DotchiLoopMode.WALLS -> wallKeyAt(x, y, draft.rows, draft.cols)?.let { k ->
                            onChange { DotchiLoopAuthoring.toggleWall(it, k) }
                        }
                        DotchiLoopMode.CIRCLES -> {
                            val r = floor(y).toInt()
                            val c = floor(x).toInt()
                            onChange { DotchiLoopAuthoring.cycleCircle(it, r, c) }
                        }
                    }
                },
                problemCells = (format + warnings).map { it.r to it.c }.toSet(),
            )
        }

        Text(
            when (mode) {
                DotchiLoopMode.WALLS -> "Tap a line between two cells to toggle a room wall."
                DotchiLoopMode.CIRCLES -> "Tap a cell to cycle its circle: none, white, black."
            },
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        GridEdgeControls(
            onAddRow = { top -> onChange { DotchiLoopAuthoring.addRow(it, top) } },
            onAddCol = { left -> onChange { DotchiLoopAuthoring.addCol(it, left) } },
            onRemoveRow = { top -> onChange { DotchiLoopAuthoring.removeEdgeRow(it, top) } },
            onRemoveCol = { left -> onChange { DotchiLoopAuthoring.removeEdgeCol(it, left) } },
            canRemoveRow = draft.rows > 2,
            canRemoveCol = draft.cols > 2,
        )
    }
}
