package com.puzzleplatform.player.ui.board

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.BalloonBoxEngine
import com.puzzleplatform.player.ui.theme.themed

private val MINI_BG: Color get() = themed(Color.White)
private val MINI_PROBLEM = Color(0xFFDD3333)

/**
 * A tiny, non-interactive Balloon Box preview for an Admin batch tile: grey cells, their
 * outlines and the numbers, framed in red when [hasProblems].
 */
@Composable
fun BalloonBoxMiniBoard(
    draft: BalloonBoxEngine.Board,
    hasProblems: Boolean,
    modifier: Modifier = Modifier,
    size: Dp = 104.dp,
) {
    Canvas(modifier.size(size)) {
        val rows = draft.rows
        val cols = draft.cols
        if (rows < 1 || cols < 1 || draft.cells.any { it.size != cols }) {
            if (hasProblems) drawRect(MINI_PROBLEM, Offset.Zero, this.size, style = Stroke(3.dp.toPx()))
            return@Canvas
        }
        val box = minOf(this.size.width, this.size.height)
        val step = box / maxOf(rows, cols)
        val left = (box - step * cols) / 2
        val top = (box - step * rows) / 2
        drawRect(MINI_BG, Offset.Zero, Size(box, box))
        translate(left, top) {
            drawBalloonBoxGrid(draft, null, step, thick = maxOf(1.5f, step * 0.1f))
        }
        if (hasProblems) drawRect(MINI_PROBLEM, Offset.Zero, Size(box, box), style = Stroke(3.dp.toPx()))
    }
}
