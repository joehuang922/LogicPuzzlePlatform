package com.puzzleplatform.player.ui.board

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.DotPlateEngine
import com.puzzleplatform.player.ui.theme.themed

private val MINI_PROBLEM = Color(0xFFDD3333)

/**
 * A tiny, non-interactive Dot Plate preview for an Admin batch tile: the border, the
 * given lines and the dots, framed in red when [hasProblems].
 */
@Composable
fun DotPlateMiniBoard(
    draft: DotPlateEngine.Board,
    hasProblems: Boolean,
    modifier: Modifier = Modifier,
    size: Dp = 104.dp,
) {
    Canvas(modifier.size(size)) {
        val rows = draft.rows
        val cols = draft.cols
        if (rows <= 0 || cols <= 0) return@Canvas
        val box = minOf(this.size.width, this.size.height)
        // A margin of a fifth of a cell all round, so border dots show whole.
        val cell = box / (maxOf(rows, cols) + 0.4f)
        val left = (box - cell * cols) / 2
        val top = (box - cell * rows) / 2
        val ink = themed(Color(0xFF222222))
        val thick = maxOf(1.5f, cell * 0.08f)

        drawRect(themed(Color.White), Offset(left, top), Size(cols * cell, rows * cell))
        for (r in draft.h.indices) for (c in draft.h[r].indices) {
            if (draft.h[r][c] != 1) continue
            val y = top + (r + 1) * cell
            drawLine(ink, Offset(left + c * cell, y), Offset(left + (c + 1) * cell, y), thick)
        }
        for (r in draft.v.indices) for (c in draft.v[r].indices) {
            if (draft.v[r][c] != 1) continue
            val x = left + (c + 1) * cell
            drawLine(ink, Offset(x, top + r * cell), Offset(x, top + (r + 1) * cell), thick)
        }
        drawRect(ink, Offset(left, top), Size(cols * cell, rows * cell), style = Stroke(thick))
        for (r in 0..rows) for (c in 0..cols) {
            if (draft.isDot(r, c)) drawCircle(ink, cell * 0.14f, Offset(left + c * cell, top + r * cell))
        }
        if (hasProblems) {
            drawRect(MINI_PROBLEM, Offset(left, top), Size(cols * cell, rows * cell), style = Stroke(3.dp.toPx()))
        }
    }
}
