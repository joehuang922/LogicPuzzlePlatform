package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.SukoroEngine
import com.puzzleplatform.player.ui.theme.themed

private val LINE_THIN: Color get() = themed(Color(0xFF444444))
private val BORDER: Color get() = themed(Color(0xFF111111))
private val GIVEN: Color get() = themed(Color(0xFF111111))
private val MARK: Color get() = themed(Color(0xFF777777))
private val SELECT_FILL: Color get() = themed(Color(0xFFE0E8FF))
private val PLAYER = Color(0xFF2563EB)
private val ERROR = Color(0xFFD32F2F)
private val ERROR_FILL = Color(0xFFFDE8E8)

/** The keys a Sukoro [DigitBar] has after 1-4: the player's circle and cross. */
val SUKORO_MARK_KEYS = listOf("○" to SukoroEngine.CIRCLE, "×" to SukoroEngine.CROSS)

/**
 * Compose Canvas renderer for Sukoro (puzzle type 74), the analog of
 * frontend/src/components/SukoroBoard.tsx.
 *
 * A tap selects a cell without a given and the play screen's [DigitBar] enters its number,
 * ○ (a number goes here) or × (stays empty). Givens are bold black, player numbers blue,
 * marks gray. With [liveValidate] on, what is already wrong is drawn red.
 *
 * The Admin review editor sets [editing], so that givens can be selected too, and
 * passes [problemCells] (row, col) to outline.
 */
@Composable
fun SukoroBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    modifier: Modifier = Modifier,
    liveValidate: Boolean = false,
    editing: Boolean = false,
    problemCells: Set<Pair<Int, Int>> = emptySet(),
) {
    // Keyed on the canon too: the Admin review editor changes it under a stable id.
    val board = remember(puzzle.id, puzzle.canonRepr) { SukoroEngine.parseBoard(puzzle) }
    val rows = board.rows
    val cols = board.cols
    if (rows == 0 || cols == 0) return

    val boardState = rememberUpdatedState(board)
    val selectedState = rememberUpdatedState(selectedCell)
    val onSelect = rememberUpdatedState(onSelectCell)
    val grid = remember(board, userValues) { SukoroEngine.grid(board, userValues) }
    val broken = remember(board, userValues, liveValidate) {
        if (liveValidate) SukoroEngine.brokenCells(board, userValues) else emptySet()
    }

    ZoomableBoard(
        cols = cols,
        rows = rows,
        resetKey = puzzle.id,
        modifier = modifier,
        onTapCell = { col, row ->
            if (!editing && boardState.value.isGiven(row, col)) return@ZoomableBoard
            val key = SukoroEngine.cellKey(col, row)
            onSelect.value(if (selectedState.value == key) null else key)
        },
    ) { cell ->
        drawRect(themed(Color.White), Offset.Zero, Size(cols * cell, rows * cell))
        for ((r, c) in broken) drawRect(ERROR_FILL, Offset(c * cell, r * cell), Size(cell, cell))
        selectedCell?.split(",")?.mapNotNull { it.toIntOrNull() }?.takeIf { it.size == 2 }?.let { (c, r) ->
            drawRect(SELECT_FILL, Offset(c * cell, r * cell), Size(cell, cell))
        }
        for (r in 0 until rows) for (c in 0 until cols) {
            val v = grid[r][c]
            val center = Offset((c + 0.5f) * cell, (r + 0.5f) * cell)
            val bad = (r to c) in broken
            when (v) {
                SukoroEngine.UNSET -> Unit
                SukoroEngine.CIRCLE ->
                    drawCircle(if (bad) ERROR else MARK, cell * 0.2f, center, style = Stroke(1.8.dp.toPx()))
                SukoroEngine.CROSS -> {
                    val d = cell * 0.14f
                    val width = 1.8.dp.toPx()
                    drawLine(MARK, center + Offset(-d, -d), center + Offset(d, d), width, StrokeCap.Round)
                    drawLine(MARK, center + Offset(d, -d), center + Offset(-d, d), width, StrokeCap.Round)
                }
                else -> {
                    val given = board.isGiven(r, c)
                    drawNumber(v, center, cell, if (bad) ERROR else if (given) GIVEN else PLAYER, given)
                }
            }
        }
        val thin = 1.dp.toPx()
        for (i in 1 until rows) drawLine(LINE_THIN, Offset(0f, i * cell), Offset(cols * cell, i * cell), strokeWidth = thin)
        for (i in 1 until cols) drawLine(LINE_THIN, Offset(i * cell, 0f), Offset(i * cell, rows * cell), strokeWidth = thin)
        drawRect(BORDER, Offset.Zero, Size(cols * cell, rows * cell), style = Stroke(3.dp.toPx()))
        for ((r, c) in problemCells) {
            val inset = cell * 0.1f
            drawRect(ERROR, Offset(c * cell + inset, r * cell + inset), Size(cell - 2 * inset, cell - 2 * inset),
                style = Stroke(2.dp.toPx()))
        }
    }
}

private fun DrawScope.drawNumber(number: Int, center: Offset, cell: Float, color: Color, bold: Boolean) {
    val paint = android.graphics.Paint().apply {
        this.color = color.toArgb()
        textSize = cell * 0.58f
        textAlign = android.graphics.Paint.Align.CENTER
        isAntiAlias = true
        if (bold) typeface = android.graphics.Typeface.DEFAULT_BOLD
    }
    val fm = paint.fontMetrics
    drawContext.canvas.nativeCanvas.drawText(number.toString(), center.x, center.y - (fm.ascent + fm.descent) / 2, paint)
}
