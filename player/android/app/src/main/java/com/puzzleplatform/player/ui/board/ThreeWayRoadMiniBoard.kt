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
import com.puzzleplatform.player.puzzle.ThreeWayRoadDraft
import com.puzzleplatform.player.ui.theme.themed

private val MINI_BG: Color get() = themed(Color.White)
private val MINI_LINE: Color get() = themed(Color(0xFFBBBBBB))
private val MINI_OUTLINE: Color get() = themed(Color(0xFF222222))
private val MINI_PROBLEM = Color(0xFFDD3333)

/**
 * A tiny, non-interactive Three-way Road preview for an Admin batch tile: the parsed grid,
 * its ▽ cells and its circles on the grid lines, framed in red when [hasProblems].
 */
@Composable
fun ThreeWayRoadMiniBoard(
    draft: ThreeWayRoadDraft,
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

        drawRect(MINI_BG, Offset(left, top), Size(cols * cell, rows * cell))
        val thin = 0.5.dp.toPx()
        for (r in 0..rows) drawLine(MINI_LINE, Offset(left, top + r * cell), Offset(left + cols * cell, top + r * cell), thin)
        for (c in 0..cols) drawLine(MINI_LINE, Offset(left + c * cell, top), Offset(left + c * cell, top + rows * cell), thin)

        for ((r, c) in draft.triangles) {
            if (r in 0 until rows && c in 0 until cols) drawThreeWayRoadTriangle(r, c, cell, left, top)
        }
        val radius = cell * 0.2f
        val ring = maxOf(1f, cell * 0.06f)
        for (circle in draft.circles) {
            val center = Offset(left + circle.dc / 2f * cell, top + circle.dr / 2f * cell)
            drawCircle(KURALIN_CIRCLE_FILL.getOrElse(circle.color) { themed(Color.White) }, radius, center)
            drawCircle(MINI_OUTLINE, radius, center, style = Stroke(ring))
        }
        if (hasProblems) {
            drawRect(MINI_PROBLEM, Offset(left, top), Size(cols * cell, rows * cell), style = Stroke(3.dp.toPx()))
        }
    }
}
