package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.ColorNonogramAuthoring
import com.puzzleplatform.player.puzzle.ColorNonogramEngine
import com.puzzleplatform.player.ui.board.ColorNonogramBoard

/**
 * Review body for a Color Nonogram, the Android analog of the web's ColorNonogramEditor:
 * the clues on the read-only player board, the problems, the palette (rename a misread
 * color, remove an unused one) with its per-color totals, then one text field per line.
 */
@Composable
fun ColorNonogramEditor(
    draft: ColorNonogramEngine.Board,
    onChange: ((ColorNonogramEngine.Board) -> ColorNonogramEngine.Board) -> Unit,
) {
    val small = MaterialTheme.typography.bodySmall
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val error = MaterialTheme.colorScheme.error
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("${draft.rows} rows × ${draft.cols} columns", style = small, color = muted)
        for (problem in ColorNonogramAuthoring.formatProblems(draft)) Text(problem, style = small, color = error)
        for (warning in ColorNonogramAuthoring.warnings(draft)) Text("Check: $warning", style = small, color = muted)

        ColorNonogramBoard(
            puzzle = ColorNonogramAuthoring.previewPuzzle(draft),
            userValues = emptyMap(),
            liveValidate = false,
            tool = 1,
            onSetCell = { _, _, _ -> },
        )

        Text("Colors", fontWeight = FontWeight.Medium)
        val inRows = ColorNonogramAuthoring.colorTotals(draft.rowClues, draft.palette.size)
        val inCols = ColorNonogramAuthoring.colorTotals(draft.colClues, draft.palette.size)
        draft.palette.forEachIndexed { i, name ->
            val color = i + 1
            val ink = draft.ink(color)
            var renaming by remember { mutableStateOf(false) }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(Modifier.size(32.dp).background(Color(ink.argb)), contentAlignment = Alignment.Center) {
                    Text(ink.letter.toString(), color = Color(ink.textArgb), fontWeight = FontWeight.Bold)
                }
                Box {
                    TextButton(onClick = { renaming = true }) { Text("$name ▾") }
                    DropdownMenu(expanded = renaming, onDismissRequest = { renaming = false }) {
                        for (choice in ColorNonogramEngine.INKS) {
                            DropdownMenuItem(
                                text = { Text(choice.name) },
                                onClick = {
                                    renaming = false
                                    onChange { ColorNonogramAuthoring.renameColor(it, color, choice.name) }
                                },
                            )
                        }
                    }
                }
                Text(
                    "rows ${inRows[i]}, columns ${inCols[i]}",
                    style = small,
                    color = if (inRows[i] == inCols[i]) muted else error,
                    modifier = Modifier.weight(1f),
                )
                IconButton(
                    onClick = { onChange { ColorNonogramAuthoring.removeColor(it, color) } },
                    enabled = draft.palette.size > 1 && !ColorNonogramAuthoring.colorInUse(draft, color),
                ) { Icon(Icons.Filled.Delete, contentDescription = "Remove $name") }
            }
        }

        Text(
            "Type a clue as length and color letter: 3b 1k 8b. Leave it empty for a line with nothing to paint. " +
                ColorNonogramEngine.INKS.joinToString(", ") { "${it.letter} ${it.name}" } + ".",
            style = small,
            color = muted,
        )
        for (isRow in listOf(true, false)) {
            Text(if (isRow) "Row clues (top to bottom)" else "Column clues (left to right)", fontWeight = FontWeight.Medium)
            AddLine(if (isRow) "Add row at top" else "Add column at left") {
                onChange { ColorNonogramAuthoring.addLine(it, isRow, atStart = true) }
            }
            val clues = if (isRow) draft.rowClues else draft.colClues
            clues.forEachIndexed { i, clue ->
                ClueField(
                    label = "${if (isRow) "Row" else "Column"} ${i + 1}",
                    clue = clue,
                    draft = draft,
                    lineLength = if (isRow) draft.cols else draft.rows,
                    canDelete = clues.size > 1,
                    onText = { text -> onChange { ColorNonogramAuthoring.setClue(it, isRow, i, text) } },
                    onDelete = { onChange { ColorNonogramAuthoring.removeLine(it, isRow, i) } },
                )
            }
            AddLine(if (isRow) "Add row at bottom" else "Add column at right") {
                onChange { ColorNonogramAuthoring.addLine(it, isRow, atStart = false) }
            }
        }
    }
}

@Composable
private fun AddLine(label: String, onClick: () -> Unit) {
    TextButton(onClick = onClick) {
        Icon(Icons.Filled.Add, contentDescription = null)
        Text(label)
    }
}

/**
 * One clue as text. What's typed is kept here, so a half-typed run stays while it isn't a
 * clue yet; the field follows [clue] when the line changes underneath it.
 */
@Composable
private fun ClueField(
    label: String,
    clue: List<ColorNonogramEngine.Run>,
    draft: ColorNonogramEngine.Board,
    lineLength: Int,
    canDelete: Boolean,
    onText: (String) -> Unit,
    onDelete: () -> Unit,
) {
    var text by remember { mutableStateOf(ColorNonogramAuthoring.formatClue(clue, draft)) }
    LaunchedEffect(clue, draft.palette) {
        if (ColorNonogramAuthoring.parseClueText(text, draft.palette)?.first != clue) {
            text = ColorNonogramAuthoring.formatClue(clue, draft)
        }
    }
    val unread = ColorNonogramAuthoring.parseClueText(text, draft.palette) == null
    val need = ColorNonogramAuthoring.minLength(clue)
    val note = when {
        unread -> "Not a clue yet, so not applied. Write it like 3b 1k."
        need > lineLength -> "Needs $need cells, line has $lineLength"
        else -> null
    }
    OutlinedTextField(
        value = text,
        onValueChange = {
            text = it
            onText(it)
        },
        label = { Text(label) },
        singleLine = true,
        isError = note != null,
        supportingText = note?.let { { Text(it) } },
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.None, autoCorrectEnabled = false),
        trailingIcon = {
            IconButton(onClick = onDelete, enabled = canDelete) {
                Icon(Icons.Filled.Delete, contentDescription = "Delete ${label.lowercase()}")
            }
        },
        modifier = Modifier.fillMaxWidth(),
    )
}
