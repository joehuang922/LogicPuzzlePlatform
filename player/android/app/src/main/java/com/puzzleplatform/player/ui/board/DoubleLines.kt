package com.puzzleplatform.player.ui.board

import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import com.puzzleplatform.player.ui.theme.themed

private val PAPER: Color get() = themed(Color.White)
private val INK: Color get() = themed(Color(0xFF222222))
private val ERROR = Color(0xFFD32F2F)

/**
 * Diff-1 sudoku's double lines (二重線), the analog of frontend/src/components/
 * DoubleLineLayer.tsx: each a white rounded bar outlined in ink, centred on its edge and
 * 80% of a cell long, drawn over the grid line so it interrupts it, as in print. A
 * [broken] line is outlined red; a broken plain edge gets a red dash.
 */
fun DrawScope.drawDoubleLines(cell: Float, lines: UnequalSudokuEngine.Signs, broken: Set<Gap> = emptySet()) {
    val len = cell * 0.8f
    val thick = maxOf(4f, cell * 0.18f)
    val outline = maxOf(1f, cell * 0.03f)
    fun bar(cx: Float, cy: Float, vertical: Boolean, color: Color) {
        val size = if (vertical) Size(thick, len) else Size(len, thick)
        val topLeft = Offset(cx - size.width / 2, cy - size.height / 2)
        val radius = CornerRadius(thick / 2, thick / 2)
        drawRoundRect(PAPER, topLeft, size, radius)
        drawRoundRect(color, topLeft, size, radius, style = Stroke(outline))
    }
    fun dash(cx: Float, cy: Float, vertical: Boolean) {
        val half = cell * 0.35f
        val effect = PathEffect.dashPathEffect(floatArrayOf(cell * 0.08f, cell * 0.05f))
        if (vertical) drawLine(ERROR, Offset(cx, cy - half), Offset(cx, cy + half), cell * 0.04f, pathEffect = effect)
        else drawLine(ERROR, Offset(cx - half, cy), Offset(cx + half, cy), cell * 0.04f, pathEffect = effect)
    }
    lines.right.forEachIndexed { r, row ->
        row.forEachIndexed { c, v ->
            val bad = Gap(true, r, c) in broken
            val cx = (c + 1) * cell
            val cy = (r + 0.5f) * cell
            if (v == 1) bar(cx, cy, true, if (bad) ERROR else INK) else if (bad) dash(cx, cy, true)
        }
    }
    lines.down.forEachIndexed { r, row ->
        row.forEachIndexed { c, v ->
            val bad = Gap(false, r, c) in broken
            val cx = (c + 0.5f) * cell
            val cy = (r + 1) * cell
            if (v == 1) bar(cx, cy, false, if (bad) ERROR else INK) else if (bad) dash(cx, cy, false)
        }
    }
}
