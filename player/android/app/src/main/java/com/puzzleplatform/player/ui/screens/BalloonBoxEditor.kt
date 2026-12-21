package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.BalloonBoxAuthoring
import com.puzzleplatform.player.puzzle.BalloonBoxEngine
import com.puzzleplatform.player.ui.board.BalloonBoxBoard

private enum class BalloonBoxMode { GREY, NUMBERS }

/**
 * Review body for a parsed Balloon Box board, the Android analog of the web
 * BalloonBoxEditor: the draft on the player board, its problems (also marked on the
 * board), and two modes — Grey (a tap toggles a cell grey / white) and Numbers (tap a
 * cell, type its number, blank for none; the cell turns white). Rows and columns are added
 * or removed at any edge. Format problems are listed and block creating.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun BalloonBoxEditor(
    draft: BalloonBoxEngine.Board,
    onChange: ((BalloonBoxEngine.Board) -> BalloonBoxEngine.Board) -> Unit,
) {
    var mode by remember { mutableStateOf(BalloonBoxMode.GREY) }
    var selected by remember { mutableStateOf<Pair<Int, Int>?>(null) }
    val sel = selected?.takeIf { (r, c) -> r in 0 until draft.rows && c in 0 until draft.cols }
    val format = BalloonBoxAuthoring.formatProblemCells(draft)
    val warnings = if (format.isEmpty()) BalloonBoxAuthoring.warningCells(draft) else emptyList()

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "${draft.rows} rows × ${draft.cols} columns, " +
                "${draft.cells.sumOf { row -> row.count { it == BalloonBoxEngine.GREY } }} grey cells, " +
                "${draft.numbers().size} numbers",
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
        for (p in BalloonBoxAuthoring.problems(draft)) {
            Text(p, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }

        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            for ((m, label) in listOf(BalloonBoxMode.GREY to "Grey", BalloonBoxMode.NUMBERS to "Numbers")) {
                FilterChip(
                    selected = mode == m,
                    onClick = {
                        mode = m
                        selected = null
                    },
                    label = { Text(label) },
                )
            }
        }

        if (draft.rows >= 1 && draft.cols >= 1) {
            BalloonBoxBoard(
                puzzle = BalloonBoxAuthoring.previewPuzzle(draft),
                userValues = emptyMap(),
                onApplyChanges = {},
                onEditTap = { col, row ->
                    when (mode) {
                        BalloonBoxMode.GREY -> onChange { BalloonBoxAuthoring.toggleGrey(it, row, col) }
                        BalloonBoxMode.NUMBERS -> {
                            val cell = row to col
                            selected = if (selected == cell) null else cell
                        }
                    }
                },
                selectedCell = sel.takeIf { mode == BalloonBoxMode.NUMBERS },
                problemCells = (format + warnings).mapNotNull { p -> p.r?.let { r -> p.c?.let { c -> r to c } } }.toSet(),
            )
        }

        when (mode) {
            BalloonBoxMode.GREY -> Hint("Tap a cell to toggle it grey / white.")
            BalloonBoxMode.NUMBERS -> if (sel == null) {
                Hint("Tap a cell to edit its number.")
            } else {
                val (r, c) = sel
                Text("Row ${r + 1}, column ${c + 1}", fontWeight = FontWeight.Medium)
                key(r, c) {
                    ClueNumberField(
                        label = "Number (blank for none)",
                        clue = draft.value(r, c).takeIf { it > 0 },
                        parse = BalloonBoxAuthoring::parseNumber,
                        onClue = { v -> onChange { BalloonBoxAuthoring.setNumber(it, r, c, v) } },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }

        GridEdgeControls(
            onAddRow = { top -> onChange { BalloonBoxAuthoring.addRow(it, top) } },
            onAddCol = { left -> onChange { BalloonBoxAuthoring.addCol(it, left) } },
            onRemoveRow = { top -> onChange { BalloonBoxAuthoring.removeEdgeRow(it, top) } },
            onRemoveCol = { left -> onChange { BalloonBoxAuthoring.removeEdgeCol(it, left) } },
            canRemoveRow = draft.rows > 2,
            canRemoveCol = draft.cols > 2,
        )
    }
}

@Composable
private fun Hint(text: String) {
    Text(text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
}
