package com.puzzleplatform.player.ui.board

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.UnequalSudokuDraft
import com.puzzleplatform.player.ui.theme.themed

private val MINI_TINTS get() = listOf(themed(Color(0xFFC9B8CF)), themed(Color(0xFFF5F2F6)))
private val MINI_INK: Color get() = themed(Color(0xFF3A2430))
private val PROBLEM_TINT = Color(0x33D32F2F)

/**
 * A tiny, non-interactive unequal sudoku preview for a batch tile: the print-style
 * squares and signs with the givens, tinted red when the draft has problems.
 */
@Composable
fun UnequalSudokuMiniBoard(
    draft: UnequalSudokuDraft,
    hasProblems: Boolean,
    modifier: Modifier = Modifier,
    size: Dp = 104.dp,
) {
    Canvas(modifier.size(size)) {
        val n = draft.size
        val board = minOf(this.size.width, this.size.height)
        val slot = board / n
        val inset = slot * SLOT_INSET
        val square = slot - 2 * inset
        drawBoxPlates(draft.dims, slot, MINI_TINTS)
        val paint = android.graphics.Paint().apply {
            color = themed(Color.Black).toArgb()
            textSize = square * 0.7f
            textAlign = android.graphics.Paint.Align.CENTER
            isAntiAlias = true
        }
        val fm = paint.fontMetrics
        for (r in 0 until n) for (c in 0 until n) {
            val topLeft = Offset(c * slot + inset, r * slot + inset)
            drawRect(themed(Color.White), topLeft, Size(square, square))
            drawRect(MINI_INK, topLeft, Size(square, square), style = Stroke(0.5.dp.toPx()))
            val v = draft.givens["$c,$r"] ?: 0
            if (v in 1..n) {
                drawContext.canvas.nativeCanvas.drawText(
                    v.toString(), c * slot + slot / 2, r * slot + slot / 2 - (fm.ascent + fm.descent) / 2, paint,
                )
            }
        }
        val gapPx = 2 * inset
        for (r in 0 until n) for (c in 0 until n - 1) {
            drawSign(draft.right[r][c], true, (c + 1) * slot, r * slot + slot / 2, gapPx, MINI_INK)
        }
        for (r in 0 until n - 1) for (c in 0 until n) {
            drawSign(draft.down[r][c], false, c * slot + slot / 2, (r + 1) * slot, gapPx, MINI_INK)
        }
        if (hasProblems) drawRect(PROBLEM_TINT, size = Size(board, board))
    }
}
