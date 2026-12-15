package com.puzzleplatform.player.ui.board

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import com.puzzleplatform.player.puzzle.ZigzagSudokuEngine
import com.puzzleplatform.player.ui.theme.themed

private val CAGE_INK: Color get() = themed(Color(0xFF222222))
private val CAGE_PAPER: Color get() = themed(Color.White)
private val CAGE_BROKEN = Color(0xFFD32F2F)

/** The small cage-sum font for a cell of [cell] px (web sumFont). */
fun framedSumFont(cell: Float): Float = cell / 4

/**
 * Framed sudoku's cages, the port of frontend/src/components/FramedCageLayer.tsx: a
 * dashed outline inset in each cage's cells along every side that borders another cage
 * or the board edge, joined at the corners (as printed), and each sum small in its first
 * cell's top-left corner on a paper knockout. [cageId] is each cell's cage (`[row][col]`);
 * a sum whose head ("col,row") is in [brokenHeads] turns red. A wall in [walls] with one
 * cage on both sides (mid-edit, in the admin review) is drawn red dashed on its grid line,
 * as the web editor marks it.
 */
fun DrawScope.drawFramedCages(
    cell: Float,
    cageId: Array<IntArray>,
    sums: Array<IntArray>,
    brokenHeads: Set<String> = emptySet(),
    walls: ZigzagSudokuEngine.Walls? = null,
) {
    val n = cageId.size
    val s = cell
    val inset = cell * 0.1f
    fun same(c1: Int, r1: Int, c2: Int, r2: Int) =
        c2 in 0 until n && r2 in 0 until n && cageId[r1][c1] == cageId[r2][c2]
    // wall(c, r, dc, dr): the side of (c, r) facing (c+dc, r+dr) is a cage boundary.
    fun wall(c: Int, r: Int, dc: Int, dr: Int) = !same(c, r, c + dc, r + dr)
    // A side's line runs between the two perpendicular sides: it stops at the inset where
    // that side is a wall, meets the neighbour's line where the outline runs straight on,
    // and reaches back by the inset at an inner (concave) corner.
    fun reach(wallSide: Boolean, neighbourSame: Boolean, neighbourWall: Boolean) =
        if (wallSide) inset else if (neighbourSame && neighbourWall) 0f else -inset
    val dash = PathEffect.dashPathEffect(floatArrayOf(cell / 16, cell / 20))
    val width = cell / 50
    fun seg(x1: Float, y1: Float, x2: Float, y2: Float) =
        drawLine(CAGE_INK, Offset(x1, y1), Offset(x2, y2), width, pathEffect = dash)
    for (r in 0 until n) for (c in 0 until n) {
        val x0 = c * s
        val y0 = r * s
        if (wall(c, r, 0, -1)) {
            val a = reach(wall(c, r, -1, 0), same(c, r, c - 1, r), c > 0 && wall(c - 1, r, 0, -1))
            val b = reach(wall(c, r, 1, 0), same(c, r, c + 1, r), c < n - 1 && wall(c + 1, r, 0, -1))
            seg(x0 + a, y0 + inset, x0 + s - b, y0 + inset)
        }
        if (wall(c, r, 0, 1)) {
            val a = reach(wall(c, r, -1, 0), same(c, r, c - 1, r), c > 0 && wall(c - 1, r, 0, 1))
            val b = reach(wall(c, r, 1, 0), same(c, r, c + 1, r), c < n - 1 && wall(c + 1, r, 0, 1))
            seg(x0 + a, y0 + s - inset, x0 + s - b, y0 + s - inset)
        }
        if (wall(c, r, -1, 0)) {
            val a = reach(wall(c, r, 0, -1), same(c, r, c, r - 1), r > 0 && wall(c, r - 1, -1, 0))
            val b = reach(wall(c, r, 0, 1), same(c, r, c, r + 1), r < n - 1 && wall(c, r + 1, -1, 0))
            seg(x0 + inset, y0 + a, x0 + inset, y0 + s - b)
        }
        if (wall(c, r, 1, 0)) {
            val a = reach(wall(c, r, 0, -1), same(c, r, c, r - 1), r > 0 && wall(c, r - 1, 1, 0))
            val b = reach(wall(c, r, 0, 1), same(c, r, c, r + 1), r < n - 1 && wall(c, r + 1, 1, 0))
            seg(x0 + s - inset, y0 + a, x0 + s - inset, y0 + s - b)
        }
    }
    if (walls != null) {
        val red = PathEffect.dashPathEffect(floatArrayOf(cell / 8, cell / 10))
        for (r in 0 until n) for (c in 0 until n) {
            if (r < n - 1 && walls.hAt(r, c) && cageId[r][c] == cageId[r + 1][c]) {
                drawLine(CAGE_BROKEN, Offset(c * s, (r + 1) * s), Offset((c + 1) * s, (r + 1) * s), width * 2, pathEffect = red)
            }
            if (c < n - 1 && walls.vAt(r, c) && cageId[r][c] == cageId[r][c + 1]) {
                drawLine(CAGE_BROKEN, Offset((c + 1) * s, r * s), Offset((c + 1) * s, (r + 1) * s), width * 2, pathEffect = red)
            }
        }
    }
    val font = framedSumFont(cell)
    val paint = android.graphics.Paint().apply {
        textSize = font
        isAntiAlias = true
        typeface = android.graphics.Typeface.create(android.graphics.Typeface.SANS_SERIF, android.graphics.Typeface.BOLD)
    }
    for (r in 0 until n) for (c in 0 until n) {
        val sum = sums.getOrNull(r)?.getOrNull(c) ?: 0
        if (sum <= 0) continue
        val text = sum.toString()
        val w = paint.measureText(text) + 2f
        drawRect(CAGE_PAPER, topLeft = Offset(c * s + 1.5f, r * s + 1.5f), size = Size(w, font + 1f))
        paint.color = (if ("$c,$r" in brokenHeads) CAGE_BROKEN else CAGE_INK).toArgb()
        val fm = paint.fontMetrics
        val cy = r * s + 1.5f + (font + 1f) / 2 - (fm.ascent + fm.descent) / 2
        drawContext.canvas.nativeCanvas.drawText(text, c * s + 2.5f, cy, paint)
    }
}
