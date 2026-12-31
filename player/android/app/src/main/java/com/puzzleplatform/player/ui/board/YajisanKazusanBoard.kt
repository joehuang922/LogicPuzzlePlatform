package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.YajilinAuthoring
import com.puzzleplatform.player.puzzle.YajilinEngine.Clue
import com.puzzleplatform.player.puzzle.YajilinEngine.Dir
import com.puzzleplatform.player.puzzle.YajisanKazusanEngine
import com.puzzleplatform.player.ui.theme.themed

private val LINE_THIN: Color get() = themed(Color(0xFF444444))
private val BORDER: Color get() = themed(Color(0xFF111111))
private val INK: Color get() = themed(Color(0xFF222222))
// No rooms, so a dark fill rather than BoardColors.ROOM_SHADE; a clue on it is white.
private val SHADE: Color get() = themed(Color(0xFF333333))
private val DOT_COLOR: Color get() = themed(Color(0xFF777777))
private val ERROR = Color(0xFFD32F2F)
private val SELECT = Color(0xFF4A90D9)

/**
 * Compose Canvas renderer for Yajisan-Kazusan (puzzle type 75), the analog of
 * frontend/src/components/YajisanKazusanBoard.tsx.
 *
 * Input is the shared shade/mark tap cycle ([onTapCell] -> PlayViewModel.tapShadeCell):
 * unset -> shaded -> dot, clue cells included. A clue on a shaded cell turns white. With [liveValidate] on, what the player's marks already
 * break is outlined red.
 *
 * The Admin review editor passes [selectedCell] ("col,row") to outline the cell its
 * [onTapCell] selected, and [problemCells] (row, col) to mark.
 */
@Composable
fun YajisanKazusanBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    onTapCell: (col: Int, row: Int) -> Unit,
    modifier: Modifier = Modifier,
    liveValidate: Boolean = false,
    selectedCell: String? = null,
    problemCells: Set<Pair<Int, Int>> = emptySet(),
) {
    // Keyed on the canon too: the Admin review editor changes it under a stable id.
    val board = remember(puzzle.id, puzzle.canonRepr) { YajisanKazusanEngine.parseBoard(puzzle) }
    val rows = board.rows
    val cols = board.cols
    if (rows == 0 || cols == 0) return

    val valuesState = rememberUpdatedState(userValues)
    val onTap = rememberUpdatedState(onTapCell)
    val selectedState = rememberUpdatedState(selectedCell)
    val broken = remember(board, userValues, liveValidate) {
        if (liveValidate) YajisanKazusanEngine.brokenCells(board, userValues) else emptySet()
    }

    ZoomableBoard(
        cols = cols,
        rows = rows,
        resetKey = puzzle.id,
        modifier = modifier,
        onTapCell = { col, row -> onTap.value(col, row) },
    ) { cell ->
        val values = valuesState.value
        drawRect(themed(Color.White), Offset.Zero, Size(cols * cell, rows * cell))
        for (r in 0 until rows) for (c in 0 until cols) {
            val at = Offset(c * cell, r * cell)
            when (values[YajisanKazusanEngine.cellKey(c, r)]) {
                YajisanKazusanEngine.SHADED -> drawRect(SHADE, at, Size(cell, cell))
                YajisanKazusanEngine.DOT -> {
                    // Beside a clue the dot moves to the corner.
                    val spot = if (board.clue(r, c) == null) 0.5f else 0.86f
                    drawCircle(DOT_COLOR, cell * 0.08f, Offset((c + spot) * cell, (r + spot) * cell))
                }
            }
        }
        val thin = 1.dp.toPx()
        for (i in 1 until rows) drawLine(LINE_THIN, Offset(0f, i * cell), Offset(cols * cell, i * cell), strokeWidth = thin)
        for (i in 1 until cols) drawLine(LINE_THIN, Offset(i * cell, 0f), Offset(i * cell, rows * cell), strokeWidth = thin)
        drawRect(BORDER, Offset.Zero, Size(cols * cell, rows * cell), style = Stroke(3.dp.toPx()))
        for (r in 0 until rows) for (c in 0 until cols) {
            val clue = board.clue(r, c) ?: continue
            val shaded = values[YajisanKazusanEngine.cellKey(c, r)] == YajisanKazusanEngine.SHADED
            drawArrowClue(clue, c, r, cell, if (shaded) themed(Color.White) else INK)
        }
        for ((r, c) in broken + problemCells) {
            val inset = cell * 0.1f
            drawRect(ERROR, Offset(c * cell + inset, r * cell + inset), Size(cell - 2 * inset, cell - 2 * inset),
                style = Stroke(2.dp.toPx()))
        }
        selectedState.value?.split(",")?.mapNotNull { it.toIntOrNull() }?.takeIf { it.size == 2 }?.let { (c, r) ->
            drawRect(SELECT, Offset(c * cell, r * cell), Size(cell, cell), style = Stroke(3.dp.toPx()))
        }
    }
}

/** A clue as printed: a left/right arrow above its number, an up/down arrow to the right of it. */
private fun DrawScope.drawArrowClue(clue: Clue, col: Int, row: Int, cell: Float, ink: Color) {
    val paint = android.graphics.Paint().apply {
        color = ink.toArgb()
        textAlign = android.graphics.Paint.Align.CENTER
        isAntiAlias = true
        typeface = android.graphics.Typeface.DEFAULT_BOLD
    }
    fun text(label: String, size: Float, dx: Float, dy: Float) {
        paint.textSize = cell * size
        val y = (row + 0.5f + dy) * cell - (paint.ascent() + paint.descent()) / 2
        drawContext.canvas.nativeCanvas.drawText(label, (col + 0.5f + dx) * cell, y, paint)
    }
    val above = clue.dir == Dir.LEFT || clue.dir == Dir.RIGHT
    text(clue.num.toString(), if (clue.num >= 10) 0.38f else 0.46f, if (above) 0f else -0.14f, if (above) 0.17f else 0f)
    text(YajilinAuthoring.arrow(clue.dir), 0.42f, if (above) 0f else 0.27f, if (above) -0.27f else 0f)
}
