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
import com.puzzleplatform.player.puzzle.HeyamaruEngine
import com.puzzleplatform.player.puzzle.HeyawakeEngine
import com.puzzleplatform.player.ui.theme.themed

private val GRID_BG: Color get() = themed(Color(0xFFEEEEEE))
private val LINE_THIN: Color get() = themed(Color(0xFFBBBBBB))
private val LINE_THICK: Color get() = themed(Color.Black)
private val CIRCLE: Color get() = themed(Color.Black)
private val DOT: Color get() = themed(Color(0xFF888888))
private val ERROR = Color(0xFFDD3333)

/**
 * Compose Canvas renderer for Heyamaru (puzzle type 55), the analog of
 * frontend/src/components/HeyamaruBoard.tsx: Heyawake's rooms (thick walls, a clue in a
 * room's top-left cell), with ○, ◎ or a dot per cell. A tap cycles the cell
 * unset -> ○ -> ◎ -> dot -> unset and hands the new value to [onSetCell] ("col,row",
 * 0 to clear). A clue inside a circle shrinks to fit the ring.
 *
 * With [liveValidate] ("Errors On") a clue whose room is over its number, or full and
 * off it, turns red, as do touching circles and two ◎ in a line with no ○ between.
 */
@Composable
fun HeyamaruBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    onSetCell: (key: String, value: Int) -> Unit,
    modifier: Modifier = Modifier,
    liveValidate: Boolean = false,
) {
    val board = remember(puzzle.id, puzzle.canonRepr) { HeyamaruEngine.parseBoard(puzzle) }
    val roomIds = remember(puzzle.id, puzzle.canonRepr) { HeyawakeEngine.computeRoomIds(board) }
    val rows = board.height
    val cols = board.width
    if (rows <= 0 || cols <= 0) return

    val states = remember(board, userValues) { HeyamaruEngine.states(board, userValues) }
    val errors = remember(board, states, liveValidate) {
        if (liveValidate) HeyamaruEngine.errors(board, states) else HeyamaruEngine.Errors(emptySet(), emptySet())
    }
    // The tap closure outlives a recomposition, so read the freshest values through state.
    val valuesState = rememberUpdatedState(userValues)
    val onSet = rememberUpdatedState(onSetCell)
    val statesState = rememberUpdatedState(states)
    val errorsState = rememberUpdatedState(errors)

    ZoomableBoard(
        cols = cols,
        rows = rows,
        resetKey = puzzle.id,
        modifier = modifier,
        onTapCell = { col, row ->
            val key = HeyamaruEngine.cellKey(col, row)
            onSet.value(key, HeyamaruEngine.nextState(valuesState.value[key] ?: HeyamaruEngine.UNSET))
        },
    ) { cell ->
        val s = statesState.value
        val err = errorsState.value
        if (s.size != rows) return@ZoomableBoard
        drawRect(GRID_BG, Offset(0f, 0f), Size(cols * cell, rows * cell))
        drawRoomLines(roomIds, rows, cols, cell)

        val clues = board.rooms.withIndex()
            .filter { (_, room) -> room.clue != null && room.r in 0 until rows && room.c in 0 until cols }
            .associate { (id, room) -> (room.r to room.c) to (room.clue!! to id) }
        val ring = 1.6.dp.toPx()
        for (r in 0 until rows) for (c in 0 until cols) {
            val state = s[r][c]
            val center = Offset(c * cell + cell / 2, r * cell + cell / 2)
            val color = if ((r to c) in err.cells) ERROR else CIRCLE
            if (state == HeyamaruEngine.SINGLE || state == HeyamaruEngine.DOUBLE) {
                drawCircle(color, radius = cell * 0.4f, center = center, style = Stroke(ring))
            }
            if (state == HeyamaruEngine.DOUBLE) {
                drawCircle(color, radius = cell * 0.29f, center = center, style = Stroke(ring))
            }
            if (state == HeyamaruEngine.DOT) drawCircle(DOT, radius = cell * 0.1f, center = center)
            val (clue, room) = clues[r to c] ?: continue
            val size = when (state) {
                HeyamaruEngine.DOUBLE -> 0.36f
                HeyamaruEngine.SINGLE -> 0.44f
                else -> 0.5f
            }
            drawClueText(clue, center, cell * size * (if (clue >= 10) 0.8f else 1f), if (room in err.rooms) ERROR else themed(Color.Black))
        }
    }
}

/** Thin cell lines, thick on the border and wherever two cells sit in different rooms. */
private fun DrawScope.drawRoomLines(roomIds: Array<IntArray>, rows: Int, cols: Int, cell: Float) {
    val thin = 1.dp.toPx()
    val thick = 3.dp.toPx()
    fun seg(from: Offset, to: Offset, isThick: Boolean) = drawLine(
        if (isThick) LINE_THICK else LINE_THIN, from, to,
        strokeWidth = if (isThick) thick else thin, cap = StrokeCap.Square,
    )
    for (r in 1 until rows) for (c in 0 until cols) {
        seg(Offset(c * cell, r * cell), Offset((c + 1) * cell, r * cell), roomIds[r - 1][c] != roomIds[r][c])
    }
    for (c in 1 until cols) for (r in 0 until rows) {
        seg(Offset(c * cell, r * cell), Offset(c * cell, (r + 1) * cell), roomIds[r][c - 1] != roomIds[r][c])
    }
    drawRect(LINE_THICK, Offset(0f, 0f), Size(cols * cell, rows * cell), style = Stroke(thick))
}

private fun DrawScope.drawClueText(value: Int, center: Offset, textSize: Float, color: Color) {
    val paint = android.graphics.Paint().apply {
        this.color = color.toArgb()
        this.textSize = textSize
        this.textAlign = android.graphics.Paint.Align.CENTER
        this.isAntiAlias = true
        this.typeface = android.graphics.Typeface.create(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD)
    }
    val fm = paint.fontMetrics
    drawContext.canvas.nativeCanvas.drawText(value.toString(), center.x, center.y - (fm.ascent + fm.descent) / 2, paint)
}
