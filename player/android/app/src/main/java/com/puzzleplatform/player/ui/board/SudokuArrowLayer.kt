package com.puzzleplatform.player.ui.board

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import com.puzzleplatform.player.ui.theme.themed

private val ARROW: Color get() = themed(Color(0xFF999999))
private val BROKEN = Color(0xFFD32F2F)

/**
 * Arrow sudoku's arrows, the analog of the web SudokuArrowLayer: a circle in the first
 * cell, a thin line from its edge through the cell centres, and a notched head past the
 * last cell's centre. Mid grey, red for the indices in [broken], or all in [color]. Cells
 * are (row, col).
 */
internal fun DrawScope.drawSudokuArrows(
    cell: Float,
    arrows: List<List<Pair<Int, Int>>>,
    broken: Set<Int> = emptySet(),
    color: Color = ARROW,
) {
    val stroke = Stroke(width = cell * 0.045f, join = StrokeJoin.Round)
    val radius = cell * 0.42f
    fun unit(d: Offset) = d / (d.getDistance().takeIf { it > 0f } ?: 1f)
    arrows.forEachIndexed { i, arrow ->
        if (arrow.isEmpty()) return@forEachIndexed
        val ink = if (i in broken) BROKEN else color
        val pts = arrow.map { (r, c) -> Offset((c + 0.5f) * cell, (r + 0.5f) * cell) }
        drawCircle(ink, radius = radius, center = pts[0], style = stroke)
        if (pts.size < 2) return@forEachIndexed
        val end = pts.last()
        val d = unit(end - pts[pts.size - 2])
        fun at(along: Float, across: Float) =
            Offset(end.x + (d.x * along - d.y * across) * cell, end.y + (d.y * along + d.x * across) * cell)
        val notch = at(0.22f, 0f)
        val start = pts[0] + unit(pts[1] - pts[0]) * radius
        val line = Path().apply {
            moveTo(start.x, start.y)
            for (p in pts.subList(1, pts.size - 1)) lineTo(p.x, p.y)
            lineTo(notch.x, notch.y)
        }
        drawPath(line, ink, style = stroke)
        val head = Path().apply {
            at(0.46f, 0f).let { moveTo(it.x, it.y) }
            at(0.16f, 0.12f).let { lineTo(it.x, it.y) }
            lineTo(notch.x, notch.y)
            at(0.16f, -0.12f).let { lineTo(it.x, it.y) }
            close()
        }
        drawPath(head, ink)
    }
}
