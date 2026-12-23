package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.CalcSudokuEngine
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import com.puzzleplatform.player.ui.theme.themed

private val CLUE_INK: Color get() = themed(Color(0xFF3A2430))
/** A selected gap in the admin review (web: the editor's blue gap highlight). */
private val SELECTED_GAP = Color(0x402196F3)

/**
 * Compose Canvas renderer for calc sudoku (type 66), the analog of
 * frontend/src/components/CalcSudokuBoard.tsx: the shared [GapSudokuBoard] with a sign,
 * a sum or a difference in each clued gap (numbers small and bold, a difference with its
 * minus sign). With [liveValidate], repeats and the cells of a broken clue are red, and
 * so is the clue. [onTapGap]: see [GapSudokuBoard]; [selectedGap] tints a gap (the admin
 * review's number entry).
 */
@Composable
fun CalcSudokuBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    liveValidate: Boolean,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    modifier: Modifier = Modifier,
    hintCell: String? = null,
    onTapGap: ((Gap) -> Unit)? = null,
    selectedGap: Gap? = null,
    flaggedGaps: Set<Gap> = emptySet(),
) {
    val dims = remember(puzzle.id, puzzle.canonRepr) { CalcSudokuEngine.dims(puzzle) }
    val hints = remember(puzzle.id, puzzle.canonRepr) { CalcSudokuEngine.parseHints(puzzle) }
    val signs = remember(puzzle.id, puzzle.canonRepr) { CalcSudokuEngine.parseSigns(puzzle) }
    val nums = remember(puzzle.id, puzzle.canonRepr) { CalcSudokuEngine.parseNumbers(puzzle) }
    GapSudokuBoard(
        puzzle = puzzle,
        dims = dims,
        hints = hints,
        userValues = userValues,
        conflicts = if (liveValidate) CalcSudokuEngine.findConflicts(puzzle, userValues) else emptySet(),
        brokenGaps = (if (liveValidate) CalcSudokuEngine.findBrokenClues(puzzle, userValues) else emptySet()) + flaggedGaps,
        drawGap = { gap, cx, cy, gapPx, broken ->
            if (gap == selectedGap) {
                val half = gapPx / 2f
                drawRect(
                    SELECTED_GAP,
                    topLeft = androidx.compose.ui.geometry.Offset(cx - half, cy - half),
                    size = androidx.compose.ui.geometry.Size(gapPx, gapPx),
                )
            }
            val color = if (broken) GAP_CONFLICT_COLOR else CLUE_INK
            val num = nums.at(gap)
            if (num != 0) drawGapNumber(num, cx, cy, gapPx, color)
            else drawSign(signs.at(gap), gap.horizontal, cx, cy, gapPx, color)
        },
        selectedCell = selectedCell,
        onSelectCell = onSelectCell,
        modifier = modifier,
        hintCell = hintCell,
        onTapGap = onTapGap,
    )
}

/** A sum or difference centred at ([cx], [cy]) in a gap [gapPx] wide (web: GapNumber, 0.72 of the gap). */
internal fun DrawScope.drawGapNumber(value: Int, cx: Float, cy: Float, gapPx: Float, color: Color) {
    val paint = android.graphics.Paint().apply {
        this.color = color.toArgb()
        textSize = gapPx * 0.72f
        textAlign = android.graphics.Paint.Align.CENTER
        isAntiAlias = true
        typeface = android.graphics.Typeface.create(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD)
    }
    val label = if (value < 0) "\u2212${-value}" else value.toString()
    val fm = paint.fontMetrics
    drawContext.canvas.nativeCanvas.drawText(label, cx, cy - (fm.ascent + fm.descent) / 2, paint)
}
