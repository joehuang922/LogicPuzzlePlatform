package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.CountryRoadEngine
import com.puzzleplatform.player.puzzle.KinkonkanAuthoring
import com.puzzleplatform.player.puzzle.KinkonkanEngine
import com.puzzleplatform.player.puzzle.KinkonkanEngine.Side
import com.puzzleplatform.player.puzzle.KinkonkanEngine.Slot
import com.puzzleplatform.player.ui.board.KinkonkanBoard
import com.puzzleplatform.player.ui.board.kinkonkanSlotAt
import com.puzzleplatform.player.ui.board.wallKeyAt

private enum class KinkonkanMode { CLUES, WALLS }

/**
 * Review body for a parsed Kinkonkan board, the Android analog of the web KinkonkanEditor: the
 * draft on the player board, its problems (also framed on the board), and two modes — Clues (a
 * tap beside the border picks the clue to type) and Walls (a tap snaps to the nearest interior
 * edge and toggles its wall). Rows and columns are added or removed at any edge. Edits never
 * refuse a layout; format problems are listed and block creating.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun KinkonkanEditor(
    draft: KinkonkanEngine.Board,
    onChange: ((KinkonkanEngine.Board) -> KinkonkanEngine.Board) -> Unit,
) {
    var mode by remember { mutableStateOf(KinkonkanMode.CLUES) }
    var selected by remember { mutableStateOf<Slot?>(null) }
    val slot = selected?.takeIf { it.index < draft.side(it.side).size }
    val format = KinkonkanAuthoring.formatProblemList(draft)

    fun resize(change: (KinkonkanEngine.Board) -> KinkonkanEngine.Board) {
        selected = null
        onChange(change)
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            "${draft.rows} rows × ${draft.cols} columns, ${CountryRoadEngine.rooms(draft.walls).second} rooms, " +
                "${Side.entries.sumOf { side -> draft.side(side).count { it != "" } }} clues",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (format.isNotEmpty()) {
            Text(
                "Fix before creating — walls close off rooms, every letter comes twice with one number:",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = FontWeight.Medium,
                color = MaterialTheme.colorScheme.error,
            )
        }
        for (p in KinkonkanAuthoring.problems(draft)) {
            Text(p, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }

        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            for ((m, label) in listOf(KinkonkanMode.CLUES to "Clues", KinkonkanMode.WALLS to "Walls")) {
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
            KinkonkanBoard(
                puzzle = KinkonkanAuthoring.previewPuzzle(draft),
                userValues = emptyMap(),
                onSetCell = { _, _ -> },
                onEditTap = { x, y ->
                    val tapped = kinkonkanSlotAt(x, y, draft.rows, draft.cols)
                    when (mode) {
                        KinkonkanMode.CLUES -> selected = if (selected == tapped) null else tapped
                        // A tap in the margin is beside the grid, not on a wall at its edge.
                        KinkonkanMode.WALLS -> if (x in 0f..draft.cols.toFloat() && y in 0f..draft.rows.toFloat()) {
                            wallKeyAt(x, y, draft.rows, draft.cols)?.let { k -> onChange { KinkonkanAuthoring.toggleWall(it, k) } }
                        }
                    }
                },
                selectedSlot = slot,
                problemCells = format.flatMap { it.cells }.toSet(),
                problemSlots = format.flatMap { it.slots }.toSet(),
            )
        }

        when {
            mode == KinkonkanMode.WALLS -> Hint("Tap a line between two cells to toggle a room wall.")
            slot == null -> Hint("Tap beside the border to type a clue there.")
            else -> key(slot) {
                // The field keeps its own text: the draft comes back a frame later.
                var text by remember { mutableStateOf(draft.side(slot.side)[slot.index]) }
                OutlinedTextField(
                    value = text,
                    onValueChange = { typed ->
                        text = KinkonkanAuthoring.cleanClue(typed)
                        val clue = text
                        onChange { KinkonkanAuthoring.setClue(it, slot, clue) }
                    },
                    label = { Text("${slotName(slot)}: letter and number, e.g. A2 (blank for none)") },
                    singleLine = true,
                    isError = text != "" && KinkonkanEngine.parseClue(text) == null,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, autoCorrectEnabled = false),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }

        GridEdgeControls(
            onAddRow = { top -> resize { KinkonkanAuthoring.addRow(it, top) } },
            onAddCol = { left -> resize { KinkonkanAuthoring.addCol(it, left) } },
            onRemoveRow = { top -> resize { KinkonkanAuthoring.removeEdgeRow(it, top) } },
            onRemoveCol = { left -> resize { KinkonkanAuthoring.removeEdgeCol(it, left) } },
            canRemoveRow = draft.rows > 2,
            canRemoveCol = draft.cols > 2,
        )
    }
}

private fun slotName(slot: Slot): String = when (slot.side) {
    Side.TOP -> "Above column"
    Side.RIGHT -> "Right of row"
    Side.BOTTOM -> "Below column"
    Side.LEFT -> "Left of row"
} + " ${slot.index + 1}"

@Composable
private fun Hint(text: String) {
    Text(text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
}
