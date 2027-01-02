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
import com.puzzleplatform.player.puzzle.IcebarnEngine
import com.puzzleplatform.player.ui.theme.themed

private val MINI_BG: Color get() = themed(Color.White)
private val MINI_LINE: Color get() = themed(Color(0xFFCCCCCC))
private val MINI_WALL: Color get() = themed(Color(0xFF222222))
private val MINI_ICE: Color get() = themed(Color(0xFFBBBBBB))
private val MINI_PROBLEM = Color(0xFFDD3333)

/**
 * A tiny, non-interactive Icebarn preview for an Admin batch tile: ice, arrows and
 * the cells IN (filled dot) and OUT (ring) lead to,
 * framed in red when [hasProblems].
 */
@Composable
fun IcebarnMiniBoard(
    draft: IcebarnEngine.Board,
    hasProblems: Boolean,
    modifier: Modifier = Modifier,
    size: Dp = 104.dp,
) {
    Canvas(modifier.size(size)) {
        val rows = draft.rows
        val cols = draft.cols
        if (rows < 1 || cols < 1) return@Canvas
        val box = minOf(this.size.width, this.size.height)
        val step = box / maxOf(rows, cols)
        val left = (box - step * cols) / 2
        val top = (box - step * rows) / 2
        val wall = maxOf(1.5f, step * 0.1f)

        drawRect(MINI_BG, Offset.Zero, Size(box, box))
        for (r in 0 until rows) for (c in 0 until cols) {
            if (draft.isIce(r, c)) drawRect(MINI_ICE, Offset(left + c * step, top + r * step), Size(step, step))
        }
        for (r in 1 until rows) drawLine(MINI_LINE, Offset(left, top + r * step), Offset(left + cols * step, top + r * step), 1f)
        for (c in 1 until cols) drawLine(MINI_LINE, Offset(left + c * step, top), Offset(left + c * step, top + rows * step), 1f)
        drawRect(MINI_WALL, Offset(left, top), Size(cols * step, rows * step), style = Stroke(wall))
        // An arrow is a stroke across its line with a dot for its head.
        fun arrow(x: Float, y: Float, dx: Float, dy: Float) {
            val at = Offset(left + x * step, top + y * step)
            val reach = Offset(dx, dy) * (step * 0.3f)
            drawLine(MINI_WALL, at - reach, at + reach, maxOf(1f, step * 0.08f))
            drawCircle(MINI_WALL, step * 0.14f, at + reach)
        }
        fun way(x: Int) = if (x == IcebarnEngine.ALONG) 1f else -1f
        draft.h.forEachIndexed { r, row -> row.forEachIndexed { c, x -> if (x != 0) arrow(c + 1f, r + 0.5f, way(x), 0f) } }
        draft.v.forEachIndexed { r, row -> row.forEachIndexed { c, x -> if (x != 0) arrow(c + 0.5f, r + 1f, 0f, way(x)) } }
        fun center(place: IcebarnEngine.Opening) =
            place.cell(rows, cols).let { (r, c) -> Offset(left + (c + 0.5f) * step, top + (r + 0.5f) * step) }
        drawCircle(MINI_WALL, step * 0.25f, center(draft.entry))
        drawCircle(MINI_WALL, step * 0.25f, center(draft.out), style = Stroke(maxOf(1f, step * 0.1f)))
        if (hasProblems) drawRect(MINI_PROBLEM, Offset.Zero, Size(box, box), style = Stroke(3.dp.toPx()))
    }
}
