package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import com.puzzleplatform.player.puzzle.RelayPlay
import com.puzzleplatform.player.ui.theme.themed

/**
 * Relay marks on a sudoku-family board (docs/relay/relay.md, Phase 4), the Android twin
 * of the web's RelayCellLayer. The Play screen provides them through [LocalRelayCells];
 * the four shared sudoku boards (SudokuBoard, GapSudokuBoard, ComboSudokuBoard,
 * ChainSudokuBoard) draw the pale carried-cell fill under the grid ([drawRelayUnder])
 * and the boxed letters plus the arrival animation over the digits ([drawRelayOver]).
 * Outside relay play nothing is provided and nothing is drawn.
 */
data class RelayCells(
    val cells: List<RelayPlay.Cell>,
    /** Arrival animation progress, 0 to 1; 1 when there is none (or it is over). */
    val arrival: Float = 1f,
)

val LocalRelayCells = compositionLocalOf<RelayCells?> { null }

// Board-theme literals (CLAUDE.md): pale highlight, paper, ink.
private val CARRIED_FILL: Color get() = themed(Color(0xFFFFF3C4))
private val PAPER: Color get() = themed(Color.White)
private val INK: Color get() = themed(Color(0xFF222222))
private val RING = Color(0xFFF59E0B)

/** The pale fill under each carried cell. [left]/[top] give a cell's square, [size] its side. */
fun DrawScope.drawRelayUnder(relay: RelayCells?, left: (Int) -> Float, top: (Int) -> Float, size: Float) {
    for (cell in relay?.cells.orEmpty()) {
        if (!cell.carried) continue
        drawRect(CARRIED_FILL, Offset(left(cell.c) + 1, top(cell.r) + 1), Size(size - 2, size - 2))
    }
}

private fun seg(p: Float, from: Float, to: Float): Float = ((p - from) / (to - from)).coerceIn(0f, 1f)

/**
 * The boxed letters, and while [RelayCells.arrival] runs, each carried digit leaving its
 * letter box, growing into the cell and settling on the given with a pulsing ring.
 * [bottomRight]: framed sudoku keeps the top-left corner for its cage sums.
 */
fun DrawScope.drawRelayOver(
    relay: RelayCells?,
    left: (Int) -> Float,
    top: (Int) -> Float,
    size: Float,
    bottomRight: Boolean = false,
) {
    if (relay == null) return
    val box = size * 0.3f
    val p = relay.arrival
    for (cell in relay.cells) {
        val x0 = left(cell.c)
        val y0 = top(cell.r)
        val bx = if (bottomRight) x0 + size - box - 2f else x0 + 2f
        val by = if (bottomRight) y0 + size - box - 2f else y0 + 2f
        if (p < 1f && cell.carried && cell.digit != null) {
            // Cover the given until the flying digit lands on it.
            val cover = 1f - seg(p, 0.85f, 1f)
            drawRect(CARRIED_FILL.copy(alpha = cover), Offset(x0 + 1, y0 + 1), Size(size - 2, size - 2))
            val fly = seg(p, 0.15f, 0.7f)
            val eased = 1f - (1f - fly) * (1f - fly) * (1f - fly)
            val scale = when {
                p < 0.7f -> 0.35f + eased * (1.35f - 0.35f)
                else -> 1.35f - seg(p, 0.7f, 0.85f) * 0.35f
            }
            val cx = (bx + box / 2) + ((x0 + size / 2) - (bx + box / 2)) * eased
            val cy = (by + box / 2) + ((y0 + size / 2) - (by + box / 2)) * eased
            val alpha = 1f - seg(p, 0.85f, 1f)
            drawCenteredText(cell.digit.toString(), cx, cy, size * 0.55f * scale, INK.copy(alpha = alpha), bold = true)
            val ringAlpha = if (p < 0.75f) seg(p, 0.65f, 0.75f) else 1f - seg(p, 0.75f, 1f)
            if (ringAlpha > 0f) {
                val grow = 1f + seg(p, 0.75f, 1f) * 0.6f
                val s = (size - 2) * grow
                drawRect(
                    RING.copy(alpha = ringAlpha),
                    Offset(x0 + size / 2 - s / 2, y0 + size / 2 - s / 2),
                    Size(s, s),
                    style = Stroke(size * 0.07f),
                )
            }
        }
        drawRect(PAPER, Offset(bx, by), Size(box, box))
        drawRect(INK, Offset(bx, by), Size(box, box), style = Stroke(maxOf(1f, size * 0.03f)))
        drawCenteredText(cell.label, bx + box / 2, by + box / 2, box * 0.78f, INK, bold = true)
    }
}

private fun DrawScope.drawCenteredText(text: String, cx: Float, cy: Float, textSize: Float, color: Color, bold: Boolean) {
    val paint = android.graphics.Paint().apply {
        this.color = color.toArgb()
        this.textSize = textSize
        this.textAlign = android.graphics.Paint.Align.CENTER
        this.isAntiAlias = true
        this.typeface = if (bold) android.graphics.Typeface.DEFAULT_BOLD else android.graphics.Typeface.DEFAULT
    }
    val fm = paint.fontMetrics
    drawContext.canvas.nativeCanvas.drawText(text, cx, cy - (fm.ascent + fm.descent) / 2, paint)
}
