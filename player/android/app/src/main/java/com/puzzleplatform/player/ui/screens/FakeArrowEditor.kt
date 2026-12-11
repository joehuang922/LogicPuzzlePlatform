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
import com.puzzleplatform.player.puzzle.FakeArrowAuthoring
import com.puzzleplatform.player.ui.board.FakeArrowBoard
import com.puzzleplatform.player.ui.board.wallKeyAt
import kotlin.math.floor

private enum class FakeArrowMode { WALLS, ARROWS }

/**
 * Review body for a parsed Fake Arrow board, the Android analog of the web FakeArrowEditor:
 * the draft on the player board, its problems (rooms without an arrow tinted, problem cells
 * framed), and two modes — Walls (a tap snaps to the nearest interior edge and toggles its
 * wall) and Arrows (a tap cycles the cell none -> ↑ -> → -> ↓ -> ← -> none). Rows and
 * columns are added or removed at any edge. Edits never refuse a layout; format problems
 * are listed and block creating.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun FakeArrowEditor(
    draft: CountryRoadEngine.Board,
    onChange: ((CountryRoadEngine.Board) -> CountryRoadEngine.Board) -> Unit,
) {
    var mode by remember { mutableStateOf(FakeArrowMode.ARROWS) }
    val format = FakeArrowAuthoring.formatProblemCells(draft)
    val warnings = if (format.isEmpty()) FakeArrowAuthoring.warningCells(draft) else emptyList()

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "${draft.rows} rows × ${draft.cols} columns, ${CountryRoadEngine.rooms(draft).second} rooms, " +
                "${draft.cells.sumOf { row -> row.count { it in 1..4 } }} arrows",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (format.isNotEmpty()) {
            Text(
                "Fix before creating — walls close off rooms, an arrow in every room:",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.Medium,
                color = MaterialTheme.colorScheme.error,
            )
        }
        for (p in FakeArrowAuthoring.problems(draft)) {
            Text(p, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }

        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            for ((m, label) in listOf(FakeArrowMode.ARROWS to "Arrows", FakeArrowMode.WALLS to "Walls")) {
                FilterChip(selected = mode == m, onClick = { mode = m }, label = { Text(label) })
            }
        }

        if (draft.rows >= 2 && draft.cols >= 2) {
            FakeArrowBoard(
                puzzle = FakeArrowAuthoring.previewPuzzle(draft),
                userValues = emptyMap(),
                onTapCell = { _, _ -> },
                onApplyChanges = {},
                onEditTap = { x, y ->
                    when (mode) {
                        FakeArrowMode.WALLS -> wallKeyAt(x, y, draft.rows, draft.cols)?.let { k ->
                            onChange { FakeArrowAuthoring.toggleWall(it, k) }
                        }
                        FakeArrowMode.ARROWS -> {
                            val r = floor(y).toInt()
                            val c = floor(x).toInt()
                            onChange { FakeArrowAuthoring.cycleArrow(it, r, c) }
                        }
                    }
                },
                problemCells = (format + warnings).map { it.r to it.c }.toSet(),
                badRoomCells = FakeArrowAuthoring.unarmedCells(draft),
            )
        }

        Text(
            when (mode) {
                FakeArrowMode.WALLS -> "Tap a line between two cells to toggle a room wall."
                FakeArrowMode.ARROWS -> "Tap a cell to cycle its arrow: none, ↑, →, ↓, ←."
            },
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        GridEdgeControls(
            onAddRow = { top -> onChange { FakeArrowAuthoring.addRow(it, top) } },
            onAddCol = { left -> onChange { FakeArrowAuthoring.addCol(it, left) } },
            onRemoveRow = { top -> onChange { FakeArrowAuthoring.removeEdgeRow(it, top) } },
            onRemoveCol = { left -> onChange { FakeArrowAuthoring.removeEdgeCol(it, left) } },
            canRemoveRow = draft.rows > 2,
            canRemoveCol = draft.cols > 2,
        )
    }
}
