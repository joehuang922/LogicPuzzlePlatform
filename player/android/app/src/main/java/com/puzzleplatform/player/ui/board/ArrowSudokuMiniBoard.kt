package com.puzzleplatform.player.ui.board

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.ArrowSudokuDraft
import com.puzzleplatform.player.ui.theme.themed

private const val SIZE = 9
private val MINI_THIN: Color get() = themed(Color(0xFFBBBBBB))
private val PROBLEM_TINT = Color(0x33D32F2F)

/**
 * A tiny, non-interactive arrow sudoku preview for a batch tile: the box lines, the arrows
 * and the givens, tinted red when the draft has problems.
 */
@Composable
fun ArrowSudokuMiniBoard(
    draft: ArrowSudokuDraft,
    hasProblems: Boolean,
    modifier: Modifier = Modifier,
    size: Dp = 104.dp,
) {
    Canvas(modifier.size(size)) {
        val board = minOf(this.size.width, this.size.height)
        val cell = board / SIZE
        val thin = 0.5.dp.toPx()
        val thick = 1.5.dp.toPx()
        drawRect(themed(Color.White), size = Size(board, board))
        drawSudokuArrows(cell, draft.arrows)
        for (i in 0..SIZE) {
            val w = if (i % 3 == 0) thick else thin
            val color = if (i % 3 == 0) themed(Color.Black) else MINI_THIN
            drawLine(color, Offset(0f, i * cell), Offset(board, i * cell), w)
            drawLine(color, Offset(i * cell, 0f), Offset(i * cell, board), w)
        }
        val paint = android.graphics.Paint().apply {
            color = themed(Color.Black).toArgb()
            textSize = cell * 0.7f
            textAlign = android.graphics.Paint.Align.CENTER
            isAntiAlias = true
        }
        val fm = paint.fontMetrics
        for (r in 0 until SIZE) for (c in 0 until SIZE) {
            val v = draft.givens["$c,$r"] ?: 0
            if (v in 1..9) {
                drawContext.canvas.nativeCanvas.drawText(
                    v.toString(), c * cell + cell / 2, r * cell + cell / 2 - (fm.ascent + fm.descent) / 2, paint,
                )
            }
        }
        if (hasProblems) drawRect(PROBLEM_TINT, size = Size(board, board))
    }
}
