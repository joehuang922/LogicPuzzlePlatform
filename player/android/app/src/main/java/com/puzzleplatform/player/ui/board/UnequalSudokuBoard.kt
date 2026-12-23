package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.SudokuEngine
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import com.puzzleplatform.player.ui.theme.themed

private val SIGN: Color get() = themed(Color(0xFF3A2430))

/**
 * Compose Canvas renderer for unequal sudoku (type 29), the analog of
 * frontend/src/components/UnequalSudokuBoard.tsx: the shared [GapSudokuBoard] with an
 * inequality chevron in each gap. With [liveValidate], repeats and cells around a broken
 * sign are red, and so is the sign. [onTapGap]: see [GapSudokuBoard].
 */
@Composable
fun UnequalSudokuBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    liveValidate: Boolean,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    modifier: Modifier = Modifier,
    hintCell: String? = null,
    onTapGap: ((Gap) -> Unit)? = null,
) {
    val dims = remember(puzzle.id, puzzle.canonRepr) { UnequalSudokuEngine.dims(puzzle) }
    val hints = remember(puzzle.id, puzzle.canonRepr) { UnequalSudokuEngine.parseHints(puzzle) }
    val signs = remember(puzzle.id, puzzle.canonRepr) { UnequalSudokuEngine.parseSigns(puzzle) }
    GapSudokuBoard(
        puzzle = puzzle,
        dims = dims,
        hints = hints,
        userValues = userValues,
        conflicts = if (liveValidate) UnequalSudokuEngine.findConflicts(puzzle, userValues) else emptySet(),
        brokenGaps = if (liveValidate) UnequalSudokuEngine.findBrokenSigns(puzzle, userValues) else emptySet(),
        drawGap = { gap, cx, cy, gapPx, broken ->
            drawSign(signs.at(gap), gap.horizontal, cx, cy, gapPx, if (broken) GAP_CONFLICT_COLOR else SIGN)
        },
        selectedCell = selectedCell,
        onSelectCell = onSelectCell,
        modifier = modifier,
        hintCell = hintCell,
        onTapGap = onTapGap,
    )
}

/**
 * A chevron centred at ([cx], [cy]) in a gap [gapPx] wide. [horizontal] gaps hold < / >,
 * vertical ones ∧ / ∨. [sign] 1: the tip faces the first cell (left / upper), 2: the
 * second; 0 draws nothing.
 */
internal fun DrawScope.drawSign(sign: Int, horizontal: Boolean, cx: Float, cy: Float, gapPx: Float, color: Color) {
    if (sign != 1 && sign != 2) return
    val depth = gapPx * 0.28f
    val spread = gapPx * 0.42f
    val dir = if (sign == 1) -1f else 1f
    val path = Path()
    if (horizontal) {
        path.moveTo(cx - dir * depth, cy - spread)
        path.lineTo(cx + dir * depth, cy)
        path.lineTo(cx - dir * depth, cy + spread)
    } else {
        path.moveTo(cx - spread, cy - dir * depth)
        path.lineTo(cx, cy + dir * depth)
        path.lineTo(cx + spread, cy - dir * depth)
    }
    drawPath(path, color, style = Stroke(width = gapPx * 0.15f, cap = StrokeCap.Round, join = StrokeJoin.Round))
}

