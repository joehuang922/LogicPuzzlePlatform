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
import com.puzzleplatform.player.puzzle.IcebarnAuthoring
import com.puzzleplatform.player.puzzle.IcebarnEngine
import com.puzzleplatform.player.ui.board.IcebarnBoard
import com.puzzleplatform.player.ui.board.wallKeyAt
import kotlin.math.floor

private enum class IcebarnMode (val label: String, val hint: String) {
    ICE("Ice", "Tap a cell to toggle its ice."),
    ARROWS("Arrows", "Tap a line between two cells to cycle its arrow: none, right or down, left or up."),
    IN("IN", "Tap at the border to put IN there."),
    OUT("OUT", "Tap at the border to put OUT there."),
}

/**
 * Review body for a parsed Icebarn board, the Android analog of the web IcebarnEditor: the draft
 * on the player board, its problems (also framed on the board), and a mode each for the ice, the
 * arrows and the two tags. Rows and columns are added or removed at any edge. Edits never refuse
 * a layout; format problems are listed and block creating.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun IcebarnEditor(
    draft: IcebarnEngine.Board,
    onChange: ((IcebarnEngine.Board) -> IcebarnEngine.Board) -> Unit,
) {
    var mode by remember { mutableStateOf(IcebarnMode.ICE) }
    val format = IcebarnAuthoring.formatProblemCells(draft)
    val warnings = if (format.isEmpty()) IcebarnAuthoring.warningCells(draft) else emptyList()

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "${draft.rows} rows × ${draft.cols} columns, ${IcebarnEngine.iceAreas(draft).size} ice areas, " +
                "${draft.arrowKeys.size} arrows",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (format.isNotEmpty()) {
            Text(
                "Fix before creating:",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.Medium,
                color = MaterialTheme.colorScheme.error,
            )
        }
        for (p in IcebarnAuthoring.problems(draft)) {
            Text(p, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }

        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            for (m in IcebarnMode.entries) {
                FilterChip(selected = mode == m, onClick = { mode = m }, label = { Text(m.label) })
            }
        }

        if (draft.rows >= 2 && draft.cols >= 2) {
            IcebarnBoard(
                puzzle = IcebarnAuthoring.previewPuzzle(draft),
                userValues = emptyMap(),
                onTapCell = { _, _ -> },
                onApplyChanges = {},
                onEditTap = { x, y ->
                    when (mode) {
                        IcebarnMode.ICE -> {
                            val r = floor(y).toInt()
                            val c = floor(x).toInt()
                            onChange { IcebarnAuthoring.toggleIce(it, r, c) }
                        }
                        IcebarnMode.ARROWS -> wallKeyAt(x, y, draft.rows, draft.cols)?.let { k ->
                            onChange { IcebarnAuthoring.cycleArrow(it, k) }
                        }
                        IcebarnMode.IN -> IcebarnAuthoring.openingAt(x, y, draft.rows, draft.cols)?.let { o ->
                            onChange { it.copy(entry = o) }
                        }
                        IcebarnMode.OUT -> IcebarnAuthoring.openingAt(x, y, draft.rows, draft.cols)?.let { o ->
                            onChange { it.copy(out = o) }
                        }
                    }
                },
                problemCells = (format + warnings).mapNotNull { it.cell }.toSet(),
            )
        }

        Text(
            mode.hint,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        GridEdgeControls(
            onAddRow = { top -> onChange { IcebarnAuthoring.addRow(it, top) } },
            onAddCol = { left -> onChange { IcebarnAuthoring.addCol(it, left) } },
            onRemoveRow = { top -> onChange { IcebarnAuthoring.removeEdgeRow(it, top) } },
            onRemoveCol = { left -> onChange { IcebarnAuthoring.removeEdgeCol(it, left) } },
            canRemoveRow = draft.rows > 2,
            canRemoveCol = draft.cols > 2,
        )
    }
}
