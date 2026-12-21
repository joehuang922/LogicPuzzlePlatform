package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.NumberSkeletonAuthoring
import com.puzzleplatform.player.puzzle.NumberSkeletonRules
import com.puzzleplatform.player.ui.board.ZoomableBoard
import com.puzzleplatform.player.ui.board.drawNumberSkeleton

/**
 * Review body for a parsed Number Skeleton, the Android analog of the web
 * NumberSkeletonEditor: the board (each slot's length at its start; tap a square to
 * toggle white cell / black block), the format problems that block saving and the
 * warnings, row/column controls at every edge, and the number list as a text field, one
 * number per line. Every edit goes straight to [onChange].
 */
@Composable
fun NumberSkeletonEditor(
    draft: NumberSkeletonRules.Board,
    onChange: ((NumberSkeletonRules.Board) -> NumberSkeletonRules.Board) -> Unit,
) {
    val draftState = rememberUpdatedState(draft)

    // The text field keeps what was typed; it resyncs only when the numbers change elsewhere.
    var numberText by remember { mutableStateOf(draft.numbers.joinToString("\n")) }
    LaunchedEffect(draft.numbers) {
        if (NumberSkeletonRules.parseNumberLines(numberText) != draft.numbers) numberText = draft.numbers.joinToString("\n")
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        val slots = NumberSkeletonRules.findSlots(draft.cells)
        Text(
            "${draft.rows} rows × ${draft.cols} columns · ${slots.size} slots, ${draft.numbers.size} numbers · tap a square: white ↔ black",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        for (problem in NumberSkeletonAuthoring.formatProblems(draft)) {
            Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
        for (warning in NumberSkeletonRules.warnings(draft)) {
            Text(warning, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.tertiary)
        }

        if (draft.rows > 0 && draft.cols > 0) {
            ZoomableBoard(
                cols = draft.cols,
                rows = draft.rows,
                resetKey = "number-skeleton-edit-${draft.rows}x${draft.cols}",
                onTapCell = { col, row -> onChange { NumberSkeletonAuthoring.toggleCell(it, col, row) } },
            ) { cell ->
                drawNumberSkeleton(draftState.value, null, emptySet(), cell, editing = true)
            }
        }

        GridEdgeControls(
            onAddRow = { top -> onChange { NumberSkeletonAuthoring.addRow(it, top) } },
            onAddCol = { left -> onChange { NumberSkeletonAuthoring.addCol(it, left) } },
            onRemoveRow = { top -> onChange { NumberSkeletonAuthoring.removeRow(it, top) } },
            onRemoveCol = { left -> onChange { NumberSkeletonAuthoring.removeCol(it, left) } },
            canRemoveRow = draft.rows > 1,
            canRemoveCol = draft.cols > 1,
        )

        OutlinedTextField(
            value = numberText,
            onValueChange = { text ->
                numberText = text
                onChange { NumberSkeletonAuthoring.setNumbers(it, text) }
            },
            label = { Text("Numbers, one per line") },
            modifier = Modifier.fillMaxWidth().heightIn(min = 160.dp),
        )
    }
}
