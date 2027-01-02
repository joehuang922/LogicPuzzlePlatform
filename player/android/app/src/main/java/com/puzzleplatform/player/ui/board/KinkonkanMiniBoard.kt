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
import com.puzzleplatform.player.puzzle.KinkonkanEngine
import com.puzzleplatform.player.ui.theme.themed

private val MINI_BG: Color get() = themed(Color.White)
private val MINI_LINE: Color get() = themed(Color(0xFFCCCCCC))
private val MINI_WALL: Color get() = themed(Color(0xFF222222))
private val MINI_PROBLEM = Color(0xFFDD3333)

/**
 * A tiny, non-interactive Kinkonkan preview for an Admin batch tile: the rooms, and a dot
 * outside the border at every clue, framed in red when [hasProblems].
 */
@Composable
fun KinkonkanMiniBoard(
    draft: KinkonkanEngine.Board,
    hasProblems: Boolean,
    modifier: Modifier = Modifier,
    size: Dp = 104.dp,
) {
    Canvas(modifier.size(size)) {
        val rows = draft.rows
        val cols = draft.cols
        if (rows < 1 || cols < 1) return@Canvas
        val box = minOf(this.size.width, this.size.height)
        val step = box / (maxOf(rows, cols) + 1.4f)
        val left = (box - step * cols) / 2
        val top = (box - step * rows) / 2
        val right = left + cols * step
        val bottom = top + rows * step
        val wall = maxOf(1.5f, step * 0.1f)
        val walls = draft.walls

        drawRect(MINI_BG, Offset.Zero, Size(box, box))
        for (r in 0 until rows - 1) for (c in 0 until cols) {
            val w = walls.wallBelow(r, c)
            drawLine(if (w) MINI_WALL else MINI_LINE, Offset(left + c * step, top + (r + 1) * step),
                Offset(left + (c + 1) * step, top + (r + 1) * step), if (w) wall else 1f)
        }
        for (r in 0 until rows) for (c in 0 until cols - 1) {
            val w = walls.wallRight(r, c)
            drawLine(if (w) MINI_WALL else MINI_LINE, Offset(left + (c + 1) * step, top + r * step),
                Offset(left + (c + 1) * step, top + (r + 1) * step), if (w) wall else 1f)
        }
        drawRect(MINI_WALL, Offset(left, top), Size(cols * step, rows * step), style = Stroke(wall))
        for (side in KinkonkanEngine.Side.entries) draft.side(side).forEachIndexed { i, text ->
            if (text == "") return@forEachIndexed
            val mid = (i + 0.5f) * step
            val out = step * 0.36f
            val at = when (side) {
                KinkonkanEngine.Side.TOP -> Offset(left + mid, top - out)
                KinkonkanEngine.Side.BOTTOM -> Offset(left + mid, bottom + out)
                KinkonkanEngine.Side.LEFT -> Offset(left - out, top + mid)
                KinkonkanEngine.Side.RIGHT -> Offset(right + out, top + mid)
            }
            drawCircle(MINI_WALL, step * 0.16f, at)
        }
        if (hasProblems) drawRect(MINI_PROBLEM, Offset.Zero, Size(box, box), style = Stroke(3.dp.toPx()))
    }
}
