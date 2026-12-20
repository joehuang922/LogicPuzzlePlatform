package com.puzzleplatform.player.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.AssistChip
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.Diagnosis
import com.puzzleplatform.player.puzzle.AuthoringType
import com.puzzleplatform.player.puzzle.BoardDraft
import com.puzzleplatform.player.puzzle.YajilinAuthoring
import com.puzzleplatform.player.puzzle.YajilinEngine
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/**
 * The parser's answer to "which clue was misread?" for a board the server's solver gate
 * proved unsolvable (parsers/src/puzzle_parsers/diagnose). Runs on its own after such a
 * rejection; any edit to the board makes it stale, so the edit drops it.
 */
sealed interface DiagnosisState {
    data object Running : DiagnosisState
    data class Done(val diagnosis: Diagnosis) : DiagnosisState
    data class Failed(val message: String) : DiagnosisState
}

/** Values the panel offers per suspect, as one-tap fixes. */
private const val FITS_SHOWN = 4

/**
 * Cells to outline on the board, as "col,row" keys: the suspects, or when no single clue
 * explains the rejection, the conflicting clues.
 */
fun DiagnosisState?.markedCells(): Set<String> {
    val d = (this as? DiagnosisState.Done)?.diagnosis ?: return emptySet()
    val cells = d.suspects.map { it.row to it.col }.ifEmpty { d.conflict.map { it.row to it.col } }
    return cells.mapTo(mutableSetOf()) { (r, c) -> "$c,$r" }
}

/** A fit's label ("←6"), or null when [type] has no one-tap fix for it. */
internal fun fitLabel(type: AuthoringType, fit: JsonObject): String? = when (type) {
    AuthoringType.YAJILIN -> yajilinFit(fit)?.let { (dir, num) -> "${YajilinAuthoring.arrow(dir)}$num" }
    else -> null
}

/** [board] with [fit] written into (col, row), or null when [type] can't apply it. */
internal fun applyFit(type: AuthoringType, board: BoardDraft, col: Int, row: Int, fit: JsonObject): BoardDraft? =
    when (type) {
        AuthoringType.YAJILIN -> yajilinFit(fit)?.let { (dir, num) ->
            val withDir = YajilinAuthoring.setDir(board.yajilin, col, row, dir)
            board.copy(yajilin = YajilinAuthoring.setNum(withDir, col, row, num))
        }
        else -> null
    }

private fun yajilinFit(fit: JsonObject): Pair<YajilinEngine.Dir, Int>? {
    val dir = (fit["dir"] as? JsonPrimitive)?.content
        ?.let { name -> YajilinEngine.Dir.entries.firstOrNull { it.name.equals(name, ignoreCase = true) } }
    val num = (fit["num"] as? JsonPrimitive)?.intOrNull
    return if (dir != null && num != null) dir to num else null
}

/**
 * Under a "no solution" rejection: the suspect clues, each a button that selects its cell
 * plus the values that would fit there (tap one to write it in); or, when no single clue
 * explains it, how many conflicting clues are outlined on the board.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DiagnosisPanel(
    type: AuthoringType,
    state: DiagnosisState?,
    onSelectCell: (String) -> Unit,
    onEditBoard: ((BoardDraft) -> BoardDraft) -> Unit,
) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    when (state) {
        null -> Unit
        DiagnosisState.Running -> Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
            Text("Looking for the misread clue…", style = MaterialTheme.typography.bodySmall, color = muted)
        }
        is DiagnosisState.Failed -> Text(
            "Couldn't look for the misread clue: ${state.message}",
            style = MaterialTheme.typography.bodySmall,
            color = muted,
        )
        is DiagnosisState.Done -> {
            val d = state.diagnosis
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                when {
                    d.suspects.isNotEmpty() -> {
                        Text(
                            if (d.suspects.size == 1) "Likely misread (outlined in red) — compare it with the photo:"
                            else "One of these clues (outlined in red) is likely misread — compare them with the photo:",
                            style = MaterialTheme.typography.bodySmall,
                        )
                        for (s in d.suspects) {
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalArrangement = Arrangement.Center,
                            ) {
                                TextButton(onClick = { onSelectCell("${s.col},${s.row}") }) {
                                    Text("Row ${s.row + 1}, column ${s.col + 1}")
                                }
                                for (fit in s.fits.take(FITS_SHOWN)) {
                                    val label = fitLabel(type, fit) ?: continue
                                    AssistChip(
                                        onClick = {
                                            onSelectCell("${s.col},${s.row}")
                                            onEditBoard { b -> applyFit(type, b, s.col, s.row, fit) ?: b }
                                        },
                                        label = { Text("Use $label") },
                                    )
                                }
                            }
                        }
                    }
                    d.conflict.isNotEmpty() -> Text(
                        "No single clue explains it, so more than one is misread: they're among the " +
                            "${d.conflict.size} clues outlined in red. Compare those with the photo.",
                        style = MaterialTheme.typography.bodySmall,
                    )
                    else -> Text(
                        "The clues don't contradict each other locally, so the misread couldn't be " +
                            "pinned down: compare the board with the photo, or copy the board JSON.",
                        style = MaterialTheme.typography.bodySmall,
                        color = muted,
                    )
                }
            }
        }
    }
}
