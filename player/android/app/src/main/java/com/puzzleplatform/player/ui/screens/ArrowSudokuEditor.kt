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
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.ArrowSudokuAuthoring
import com.puzzleplatform.player.puzzle.ArrowSudokuDraft
import com.puzzleplatform.player.puzzle.ArrowSudokuEngine
import com.puzzleplatform.player.ui.board.ArrowInput
import com.puzzleplatform.player.ui.board.ArrowSudokuBoard
import com.puzzleplatform.player.ui.board.DigitBar

/**
 * Review body for a parsed arrow sudoku, the Android analog of the web ArrowSudokuEditor:
 * the player board with the draft's arrows and every cell editable. Mode chips: *Digits*
 * (tap a cell, then a digit) and *Arrows* (a one-finger drag from the circle to the head
 * draws an arrow, diagonals included, dragging back undoes a step; a tap on an arrow
 * deletes it). Arrows change freely; overlaps are listed as format problems, marked on the
 * board, and block creating the question. Misread warnings don't block.
 */
@Composable
fun ArrowSudokuEditor(
    draft: ArrowSudokuDraft,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    onChange: ((ArrowSudokuDraft) -> ArrowSudokuDraft) -> Unit,
) {
    var arrowMode by rememberSaveable { mutableStateOf(false) }
    // The arrow being dragged, (row, col) from its circle, and where the drag last was.
    var drawing by remember { mutableStateOf<List<Pair<Int, Int>>>(emptyList()) }
    var last by remember { mutableStateOf(0f to 0f) }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        val formats = ArrowSudokuAuthoring.formatProblemCells(draft)
        if (formats.isNotEmpty()) {
            Text(
                "Fix before creating:",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.Medium,
                color = MaterialTheme.colorScheme.error,
            )
            for ((problem, _) in formats) {
                Text(problem, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
            }
        }
        val warnings = ArrowSudokuAuthoring.warnings(draft)
        if (warnings.isNotEmpty()) {
            Text("Check for a misread:", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium)
            for (warning in warnings) Text(warning, style = MaterialTheme.typography.bodySmall)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            FilterChip(selected = !arrowMode, onClick = { arrowMode = false }, label = { Text("Digits") })
            FilterChip(
                selected = arrowMode,
                onClick = {
                    arrowMode = true
                    onSelectCell(null)
                },
                label = { Text("Arrows") },
            )
        }
        ArrowSudokuBoard(
            puzzle = ArrowSudokuAuthoring.previewPuzzle(draft),
            userValues = draft.givens,
            liveValidate = true,
            selectedCell = if (arrowMode) null else selectedCell,
            onSelectCell = onSelectCell,
            problemCells = formats.flatMap { it.second }.toSet(),
            arrowInput = if (!arrowMode) null else ArrowInput(
                drawing = drawing,
                onTap = { col, row -> onChange { ArrowSudokuAuthoring.removeArrowAt(it, col, row) } },
                onStart = { col, row ->
                    val inner = 0 until ArrowSudokuEngine.SIZE
                    val cell = row.toInt() to col.toInt()
                    drawing = if (cell.first in inner && cell.second in inner) listOf(cell) else emptyList()
                    last = col to row
                },
                onMove = { col, row ->
                    if (drawing.isNotEmpty()) drawing = ArrowSudokuAuthoring.dragArrow(drawing, last, col to row)
                    last = col to row
                },
                onEnd = {
                    val arrow = drawing
                    drawing = emptyList()
                    onChange { ArrowSudokuAuthoring.addArrow(it, arrow) }
                },
            ),
        )
        Text(
            if (arrowMode) "Drag from the circle through the cell centres to the arrowhead; tap an arrow to delete it."
            else "Tap a cell to fix its digit.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (selectedCell != null && !arrowMode) {
            DigitBar(
                onDigit = { digit -> onChange { ArrowSudokuAuthoring.setGiven(it, selectedCell, digit) } },
                onClear = { onChange { ArrowSudokuAuthoring.setGiven(it, selectedCell, null) } },
                onDismiss = { onSelectCell(null) },
            )
        }
    }
}
