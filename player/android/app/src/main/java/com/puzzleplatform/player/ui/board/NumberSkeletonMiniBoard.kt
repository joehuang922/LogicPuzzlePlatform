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
import com.puzzleplatform.player.puzzle.NumberSkeletonRules
import com.puzzleplatform.player.ui.theme.themed

private val MINI_PAPER: Color get() = themed(Color.White)
private val MINI_INK: Color get() = themed(Color(0xFF222222))
private val MINI_PROBLEM = Color(0xFFDD3333)

/**
 * A tiny, non-interactive Number Skeleton preview for an Admin batch tile: white cells and
 * black blocks, framed in red when [hasProblems].
 */
@Composable
fun NumberSkeletonMiniBoard(
    draft: NumberSkeletonRules.Board,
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
        drawRect(MINI_PAPER, Offset(left, top), Size(cols * cell, rows * cell))
        for (r in 0 until rows) for (c in 0 until cols) {
            if (draft.cells[r][c] != 1) drawRect(MINI_INK, Offset(left + c * cell, top + r * cell), Size(cell, cell))
        }
        drawRect(
            if (hasProblems) MINI_PROBLEM else MINI_INK, Offset(left, top), Size(cols * cell, rows * cell),
            style = Stroke(if (hasProblems) 3.dp.toPx() else 1.dp.toPx()),
        )
    }
}
