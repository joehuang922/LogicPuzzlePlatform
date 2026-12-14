package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.JointSudokuEngine
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import com.puzzleplatform.player.ui.theme.themed

/** Joint bars in the board's ink, so they follow the board theme (web: #222). */
private val JOINT_INK: Color get() = themed(Color(0xFF222222))

/**
 * Compose Canvas renderer for joint sudoku (type 64), the analog of
 * frontend/src/components/JointSudokuBoard.tsx: the shared [GapSudokuBoard] (boxless,
 * one light plate) with a thick bar across each jointed gap. With [liveValidate], repeats
 * and the cells of a broken pair are red; a broken joint turns red, and an unjoined pair
 * holding consecutive digits shows a thin red dash where a joint would be. [onTapGap]:
 * see [GapSudokuBoard] (the admin review toggles joints with it).
 */
@Composable
fun JointSudokuBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    liveValidate: Boolean,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    modifier: Modifier = Modifier,
    hintCell: String? = null,
    onTapGap: ((Gap) -> Unit)? = null,
) {
    val dims = remember(puzzle.id, puzzle.canonRepr) { JointSudokuEngine.dims(puzzle) }
    val hints = remember(puzzle.id, puzzle.canonRepr) { JointSudokuEngine.parseHints(puzzle) }
    val joints = remember(puzzle.id, puzzle.canonRepr) { JointSudokuEngine.parseJoints(puzzle) }
    GapSudokuBoard(
        puzzle = puzzle,
        dims = dims,
        hints = hints,
        userValues = userValues,
        conflicts = if (liveValidate) JointSudokuEngine.findConflicts(puzzle, userValues) else emptySet(),
        brokenGaps = if (liveValidate) JointSudokuEngine.findBrokenJoints(puzzle, userValues) else emptySet(),
        drawGap = { gap, cx, cy, gapPx, broken ->
            val joined = joints.at(gap) == 1
            when {
                joined -> drawJoint(gap.horizontal, cx, cy, gapPx, if (broken) GAP_CONFLICT_COLOR else JOINT_INK)
                broken -> drawJoint(gap.horizontal, cx, cy, gapPx, GAP_CONFLICT_COLOR, missing = true)
            }
        },
        selectedCell = selectedCell,
        onSelectCell = onSelectCell,
        modifier = modifier,
        hintCell = hintCell,
        onTapGap = onTapGap,
    )
}

/**
 * A joint centred at ([cx], [cy]) across a gap [gapPx] wide: a bar spanning the gap,
 * about an eighth of a square thick (web: JointBar). [missing]: a thin dashed line
 * where a joint should be.
 */
internal fun DrawScope.drawJoint(
    horizontal: Boolean,
    cx: Float,
    cy: Float,
    gapPx: Float,
    color: Color,
    missing: Boolean = false,
) {
    val half = gapPx / 2f
    val (start, end) = if (horizontal) {
        Offset(cx - half, cy) to Offset(cx + half, cy)
    } else {
        Offset(cx, cy - half) to Offset(cx, cy + half)
    }
    // A square is gapPx / GAP_RATIO wide; the bar is 0.14 of it, as on web.
    val square = gapPx / GAP_RATIO
    if (missing) {
        drawLine(
            color, start, end, strokeWidth = square * 0.04f,
            pathEffect = PathEffect.dashPathEffect(floatArrayOf(square * 0.075f, square * 0.05f)),
        )
    } else {
        drawLine(color, start, end, strokeWidth = square * 0.14f)
    }
}
