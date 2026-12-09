package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.DumbbellAuthoring
import com.puzzleplatform.player.puzzle.CountryRoadEngine
import com.puzzleplatform.player.ui.board.DumbbellBoard
import com.puzzleplatform.player.ui.board.wallKeyAt
import kotlin.math.floor

private enum class DumbbellMode { WALLS, NUMBERS }

/**
 * Review body for a parsed Dumbbell board, the Android analog of the web DumbbellEditor
 * (Country Road's editor on Dumbbell's board): the draft on the player board, its problems
 * (also marked on the board), and two modes — Walls (a tap snaps to the nearest interior
 * edge and toggles its wall) and Numbers (tap a cell, type its number, blank for none). Rows
 * and columns are added or removed at any edge. Edits never refuse a layout; format problems
 * are listed and block creating.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DumbbellEditor(
    draft: CountryRoadEngine.Board,
    onChange: ((CountryRoadEngine.Board) -> CountryRoadEngine.Board) -> Unit,
) {
    var mode by remember { mutableStateOf(DumbbellMode.WALLS) }
    var selected by remember { mutableStateOf<Pair<Int, Int>?>(null) }
    val sel = selected?.takeIf { (r, c) -> r in 0 until draft.rows && c in 0 until draft.cols }
    val format = DumbbellAuthoring.formatProblemCells(draft)
    val warnings = if (format.isEmpty()) DumbbellAuthoring.warningCells(draft) else emptyList()

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "${draft.rows} rows × ${draft.cols} columns, ${CountryRoadEngine.rooms(draft).second} rooms, " +
                "${draft.cells.sumOf { row -> row.count { it > 0 } }} numbers",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (format.isNotEmpty()) {
            Text(
                "Fix before creating — walls close off rooms, one number per room:",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.Medium,
                color = MaterialTheme.colorScheme.error,
            )
        }
        for (p in DumbbellAuthoring.problems(draft)) {
            Text(p, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }

        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            for ((m, label) in listOf(DumbbellMode.WALLS to "Walls", DumbbellMode.NUMBERS to "Numbers")) {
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

        if (draft.rows >= 2 && draft.cols >= 2) {
            DumbbellBoard(
                puzzle = DumbbellAuthoring.previewPuzzle(draft),
                userValues = emptyMap(),
                onApplyChanges = {},
                onEditTap = { x, y ->
                    when (mode) {
                        DumbbellMode.WALLS -> wallKeyAt(x, y, draft.rows, draft.cols)?.let { k ->
                            onChange { DumbbellAuthoring.toggleWall(it, k) }
                        }
                        DumbbellMode.NUMBERS -> {
                            val cell = floor(y).toInt() to floor(x).toInt()
                            selected = if (selected == cell) null else cell
                        }
                    }
                },
                selectedCell = sel.takeIf { mode == DumbbellMode.NUMBERS },
                problemCells = (format + warnings).map { it.r to it.c }.toSet(),
            )
        }

        when (mode) {
            DumbbellMode.WALLS -> Hint("Tap a line between two cells to toggle a room wall.")
            DumbbellMode.NUMBERS -> if (sel == null) {
                Hint("Tap a cell to edit its number.")
            } else {
                val (r, c) = sel
                Text("Row ${r + 1}, column ${c + 1}", fontWeight = FontWeight.Medium)
                key(r, c) {
                    ClueNumberField(
                        label = "Number (blank for none)",
                        clue = draft.number(r, c).takeIf { it > 0 },
                        parse = DumbbellAuthoring::parseNumber,
                        onClue = { v -> onChange { DumbbellAuthoring.setNumber(it, r, c, v) } },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }

        GridEdgeControls(
            onAddRow = { top -> onChange { DumbbellAuthoring.addRow(it, top) } },
            onAddCol = { left -> onChange { DumbbellAuthoring.addCol(it, left) } },
            onRemoveRow = { top -> onChange { DumbbellAuthoring.removeEdgeRow(it, top) } },
            onRemoveCol = { left -> onChange { DumbbellAuthoring.removeEdgeCol(it, left) } },
            canRemoveRow = draft.rows > 2,
            canRemoveCol = draft.cols > 2,
        )
    }
}

@Composable
private fun Hint(text: String) {
    Text(text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
}
