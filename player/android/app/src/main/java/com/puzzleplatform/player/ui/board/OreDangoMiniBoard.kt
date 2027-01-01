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
import com.puzzleplatform.player.puzzle.OreDangoEngine
import com.puzzleplatform.player.ui.theme.themed

private val MINI_PROBLEM = Color(0xFFDD3333)

/**
 * A tiny, non-interactive Ore Dango preview for an Admin batch tile: the circles, their
 * numbers and lines, framed in red when [hasProblems].
 */
@Composable
fun OreDangoMiniBoard(
    draft: OreDangoEngine.Board,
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

        drawRect(themed(Color.White), Offset(left, top), Size(cols * cell, rows * cell))
        for (l in draft.links) {
            if (draft.onBoard(l[0], l[1]) && draft.onBoard(l[2], l[3])) drawOreDangoLink(draft, l, cell, themed(Color.Black), left, top)
        }
        for (r in 0 until rows) for (c in 0 until cols) {
            if (!draft.isCircle(r, c)) continue
            drawOreDangoCircle(draft.clueAt(r, c), OreDangoEngine.UNSET, Offset(left + (c + 0.5f) * cell, top + (r + 0.5f) * cell), cell)
        }
        if (hasProblems) {
            drawRect(MINI_PROBLEM, Offset(left, top), Size(cols * cell, rows * cell), style = Stroke(3.dp.toPx()))
        }
    }
}
