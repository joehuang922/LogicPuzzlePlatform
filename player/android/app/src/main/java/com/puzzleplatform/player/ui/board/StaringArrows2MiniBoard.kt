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
import com.puzzleplatform.player.puzzle.StaringArrows2Engine
import com.puzzleplatform.player.ui.theme.themed

private val MINI_PROBLEM = Color(0xFFDD3333)

/**
 * A tiny, non-interactive Staring Arrows 2 preview for an Admin batch tile: black and
 * white cells and the grid (numbers are too small to read), framed in red when
 * [hasProblems].
 */
@Composable
fun StaringArrows2MiniBoard(
    draft: StaringArrows2Engine.Board,
    hasProblems: Boolean,
    modifier: Modifier = Modifier,
    size: Dp = 104.dp,
) {
    Canvas(modifier.size(size)) {
        val rows = draft.rows
        val cols = draft.cols
        if (rows <= 0 || cols <= 0) return@Canvas
        val box = minOf(this.size.width, this.size.height)
        val cell = box / maxOf(rows, cols)
        val left = (box - cell * cols) / 2
        val top = (box - cell * rows) / 2
        val ink = themed(Color(0xFF222222))
        val grid = themed(Color(0xFFBBBBBB))

        drawRect(themed(Color.White), Offset(left, top), Size(cols * cell, rows * cell))
        for (r in 0 until rows) for (c in 0 until cols) {
            if (!draft.isWhite(r, c)) drawRect(ink, Offset(left + c * cell, top + r * cell), Size(cell, cell))
        }
        for (r in 1 until rows) drawLine(grid, Offset(left, top + r * cell), Offset(left + cols * cell, top + r * cell), 1f)
        for (c in 1 until cols) drawLine(grid, Offset(left + c * cell, top), Offset(left + c * cell, top + rows * cell), 1f)
        drawRect(ink, Offset(left, top), Size(cols * cell, rows * cell), style = Stroke(1.5f))
        if (hasProblems) {
            drawRect(MINI_PROBLEM, Offset(left, top), Size(cols * cell, rows * cell), style = Stroke(3.dp.toPx()))
        }
    }
}
