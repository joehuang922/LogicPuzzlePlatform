package com.puzzleplatform.player.ui.board

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.AssistChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.NumberSkeletonEngine
import com.puzzleplatform.player.puzzle.NumberSkeletonRules
import com.puzzleplatform.player.puzzle.SkeletonRules
import com.puzzleplatform.player.ui.theme.themed

private val INK: Color get() = themed(Color(0xFF222222))
private val GRID: Color get() = themed(Color(0xFFBBBBBB))
private val SELECT_FILL: Color get() = themed(Color(0xFFDDE8FF))
private val SLOT_LABEL = Color(0xFF99AABB)

/**
 * Number Skeleton / Nansuke (puzzle type 69), the analog of
 * frontend/src/components/NumberSkeletonBoard.tsx. Tap a white cell to select a slot
 * through it (across first; tap again to switch to down), then pick a number below the
 * board: the picker lists only unused numbers of the slot's length that agree with the
 * digits already there, so placements never clash. Each pick or Clear is one atomic
 * [onApplyChanges] ("p:<slot>" -> number index + 1, 0 to clear). The number list is
 * grouped by digit count like the print, with placed numbers struck. Two fingers
 * pan/zoom via [ZoomableBoard].
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun NumberSkeletonBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    onApplyChanges: (Map<String, Int>) -> Unit,
    modifier: Modifier = Modifier,
) {
    val board = remember(puzzle.id, puzzle.canonRepr) { NumberSkeletonEngine.parse(puzzle) }
    val slots = remember(board) { NumberSkeletonRules.findSlots(board.cells) }
    if (board.rows == 0 || board.cols == 0) return
    var selected by remember(puzzle.id) { mutableStateOf<Int?>(null) }
    val placed = SkeletonRules.placements(userValues, slots.size, board.numbers.size)
    val digits = NumberSkeletonRules.grid(board, slots, placed)
    val slot = selected?.let { slots.getOrNull(it) }
    val selectedState = rememberUpdatedState(slot)
    val slotsState = rememberUpdatedState(slots)
    val digitsState = rememberUpdatedState(digits)

    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        ZoomableBoard(
            cols = board.cols,
            rows = board.rows,
            resetKey = puzzle.id,
            onTapCell = { col, row ->
                val through = SkeletonRules.slotsAt(slotsState.value, row, col)
                if (through.isNotEmpty()) {
                    val at = through.indexOfFirst { it.index == selectedState.value?.index }
                    selected = through[if (at == -1) 0 else (at + 1) % through.size].index
                }
            },
        ) { cell ->
            drawNumberSkeleton(board, digitsState.value, selectedState.value?.cells?.toSet() ?: emptySet(), cell)
        }

        if (slot == null) {
            Text(
                "Tap a white cell to pick a number for its slot; tap again to switch across/down.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        } else {
            val holds = placed[slot.index]
            Text(
                "${slot.length} digits ${slot.dir.json} from R${slot.r + 1}C${slot.c + 1}" +
                    (holds?.let { " · holds ${board.numbers[it]}" } ?: ""),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            // Identical numbers are one choice: the first unused copy.
            val picks = NumberSkeletonRules.candidates(board, slots, placed, slot)
                .filter { it != holds }
                .distinctBy { board.numbers[it] }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                for (i in picks) {
                    AssistChip(
                        onClick = { onApplyChanges(mapOf(SkeletonRules.slotKey(slot.index) to i + 1)) },
                        label = { Text(board.numbers[i], fontSize = 16.sp) },
                    )
                }
                if (holds != null) {
                    OutlinedButton(onClick = { onApplyChanges(mapOf(SkeletonRules.slotKey(slot.index) to 0)) }) {
                        Text("Clear", color = MaterialTheme.colorScheme.error)
                    }
                }
            }
            if (picks.isEmpty() && holds == null) {
                Text(
                    "No unused number fits here.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        NumberSkeletonList(board, placed.values.toSet())
    }
}

/** The number list grouped by digit count (2桁, 3桁, ...), struck where [used]. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun NumberSkeletonList(board: NumberSkeletonRules.Board, used: Set<Int>) {
    val groups = board.numbers.indices.groupBy { board.numbers[it].length }.toSortedMap()
    FlowRow(horizontalArrangement = Arrangement.spacedBy(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        for ((len, indices) in groups) {
            Column(Modifier.widthIn(min = 64.dp)) {
                Text("${len}桁", fontWeight = FontWeight.Bold)
                HorizontalDivider()
                for (i in indices) {
                    val struck = i in used
                    Text(
                        board.numbers[i],
                        textDecoration = if (struck) TextDecoration.LineThrough else TextDecoration.None,
                        color = if (struck) themed(Color(0xFF999999)) else Color.Unspecified,
                    )
                }
            }
        }
    }
}

/**
 * The board like the print: white cells, black blocks, thin grid lines and a thick
 * border; digits from [digits]. [highlight] cells are tinted. [editing] also shows each
 * slot's length faintly at its start.
 */
internal fun DrawScope.drawNumberSkeleton(
    board: NumberSkeletonRules.Board,
    digits: List<List<String>>?,
    highlight: Set<Pair<Int, Int>>,
    cell: Float,
    editing: Boolean = false,
) {
    for (r in 0 until board.rows) for (c in 0 until board.cols) {
        val fill = when {
            board.cells[r][c] != 1 -> INK
            (r to c) in highlight -> SELECT_FILL
            else -> themed(Color.White)
        }
        drawRect(fill, Offset(c * cell, r * cell), Size(cell, cell))
    }
    val thin = cell * 0.025f
    for (r in 1 until board.rows) drawLine(GRID, Offset(0f, r * cell), Offset(board.cols * cell, r * cell), thin)
    for (c in 1 until board.cols) drawLine(GRID, Offset(c * cell, 0f), Offset(c * cell, board.rows * cell), thin)
    drawRect(INK, Offset.Zero, Size(board.cols * cell, board.rows * cell), style = Stroke(cell * 0.07f))
    if (digits != null) {
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            val d = digits.getOrNull(r)?.getOrNull(c).orEmpty()
            if (d.isNotEmpty()) drawDigit(d, Offset((c + 0.5f) * cell, (r + 0.5f) * cell), cell * 0.6f, themed(Color.Black), centre = true)
        }
    }
    if (editing) {
        for (s in NumberSkeletonRules.findSlots(board.cells)) {
            val label = (if (s.dir == SkeletonRules.Dir.ACROSS) "→" else "↓") + s.length
            val at = if (s.dir == SkeletonRules.Dir.ACROSS) Offset(s.c * cell + cell * 0.22f, (s.r + 0.95f) * cell)
            else Offset((s.c + 0.78f) * cell, s.r * cell + cell * 0.3f)
            drawDigit(label, at, cell * 0.24f, SLOT_LABEL)
        }
    }
}

private fun DrawScope.drawDigit(text: String, at: Offset, size: Float, color: Color, centre: Boolean = false) {
    val paint = android.graphics.Paint().apply {
        this.color = color.toArgb()
        textSize = size
        textAlign = android.graphics.Paint.Align.CENTER
        isAntiAlias = true
    }
    val y = if (centre) at.y - (paint.fontMetrics.ascent + paint.fontMetrics.descent) / 2 else at.y
    drawContext.canvas.nativeCanvas.drawText(text, at.x, y, paint)
}
