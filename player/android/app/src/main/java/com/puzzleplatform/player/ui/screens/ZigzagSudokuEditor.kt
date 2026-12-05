package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.ZigzagSudokuAuthoring
import com.puzzleplatform.player.puzzle.ZigzagSudokuDraft
import com.puzzleplatform.player.ui.board.DigitBar
import com.puzzleplatform.player.ui.board.ZigzagSudokuBoard

/**
 * Review body for a parsed zigzag sudoku, the Android analog of the web
 * ZigzagSudokuEditor: the player board with the draft's walls and every cell editable.
 * Mode chips: *Digits* (tap a cell, then a digit) and *Walls* (tap a cell edge to toggle
 * the wall there). Walls toggle freely; a layout that isn't nine 9-cell rooms is listed
 * as a format problem and blocks creating the question. Repeated givens show red.
 */
@Composable
fun ZigzagSudokuEditor(
    draft: ZigzagSudokuDraft,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    onChange: ((ZigzagSudokuDraft) -> ZigzagSudokuDraft) -> Unit,
) {
    var wallsMode by rememberSaveable { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (ZigzagSudokuAuthoring.formatProblems(draft).isNotEmpty()) {
            Text(
                "Fix before creating — the walls must make nine rooms of nine cells:",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.Medium,
                color = MaterialTheme.colorScheme.error,
            )
        }
        for (problem in ZigzagSudokuAuthoring.problems(draft)) {
            Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            FilterChip(selected = !wallsMode, onClick = { wallsMode = false }, label = { Text("Digits") })
            FilterChip(
                selected = wallsMode,
                onClick = {
                    wallsMode = true
                    onSelectCell(null)
                },
                label = { Text("Walls") },
            )
        }
        ZigzagSudokuBoard(
            puzzle = ZigzagSudokuAuthoring.previewPuzzle(draft),
            userValues = draft.givens,
            liveValidate = true,
            selectedCell = selectedCell.takeIf { !wallsMode },
            onSelectCell = onSelectCell,
            walls = draft.walls,
            onTapEdge = if (!wallsMode) null else { fc, fr ->
                ZigzagSudokuAuthoring.edgeAt(fc, fr)?.let { (horizontal, row, col) ->
                    onChange { ZigzagSudokuAuthoring.toggleWall(it, horizontal, row, col) }
                }
            },
        )
        Text(
            if (wallsMode) "Tap near the line between two cells to toggle a room wall there."
            else "Tap a cell to fix its digit.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (selectedCell != null && !wallsMode) {
            DigitBar(
                onDigit = { digit -> onChange { ZigzagSudokuAuthoring.setGiven(it, selectedCell, digit) } },
                onClear = { onChange { ZigzagSudokuAuthoring.setGiven(it, selectedCell, null) } },
                onDismiss = { onSelectCell(null) },
            )
        }
    }
}
