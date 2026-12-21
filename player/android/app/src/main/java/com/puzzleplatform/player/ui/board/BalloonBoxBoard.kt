package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.BalloonBoxEngine
import com.puzzleplatform.player.ui.theme.drawPlayerLine
import com.puzzleplatform.player.ui.theme.themed

private val PAPER: Color get() = themed(Color.White)
private val INK: Color get() = themed(Color(0xFF222222))
private val DASH: Color get() = themed(Color(0xFF555555))
private val STRING: Color get() = themed(Color(0xFF333333))
private val SELECT_FILL: Color get() = themed(Color(0xFFFFF3C4))
private val ERROR = Color(0xFFD32F2F)
private val ERROR_FILL = Color(0x4DD32F2F)

/**
 * Compose Canvas renderer for Balloon Box (puzzle type 70), the analog of
 * frontend/src/components/BalloonBoxBoard.tsx.
 *
 * A drag draws strings between cell centres ([LoopStroke]: the first segment crossed fixes
 * draw or erase; changes go to [onApplyChanges]). A tap near the dashed line between two
 * grey cells toggles the balloon wall there ([BalloonBoxEngine.wallAt] -> [onApplyChanges]).
 * With [liveValidate] on, branches and grey-to-grey segments are tinted red, and a balloon a
 * string reaches is tinted red (and its number drawn red) when it isn't a rectangle of the
 * number's size or a second string reaches it.
 *
 * The Admin review editor passes [onEditTap] (cell): taps go there, the drag is off, and
 * no walls or strings are drawn; [selectedCell] / [problemCells] (row, col) are drawn.
 */
@Composable
fun BalloonBoxBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    onApplyChanges: (Map<String, Int>) -> Unit,
    modifier: Modifier = Modifier,
    liveValidate: Boolean = false,
    onEditTap: ((col: Int, row: Int) -> Unit)? = null,
    selectedCell: Pair<Int, Int>? = null,
    problemCells: Set<Pair<Int, Int>> = emptySet(),
) {
    val board = remember(puzzle.id, puzzle.canonRepr) { BalloonBoxEngine.parseBoard(puzzle) }
    val rows = board.rows
    val cols = board.cols
    if (rows == 0 || cols == 0) return

    val valuesState = rememberUpdatedState(userValues)
    val onApply = rememberUpdatedState(onApplyChanges)
    val onEdit = rememberUpdatedState(onEditTap)
    val editing = onEditTap != null
    val drag = remember(puzzle.id) { LoopStroke() }
    val state = remember(board, userValues) { BalloonBoxEngine.state(rows, cols, userValues) }
    val broken = remember(board, state, liveValidate) { if (liveValidate) BalloonBoxEngine.broken(board, state) else null }
    val badBalloonCells = remember(board, state, broken) {
        if (broken == null || broken.balloons.isEmpty()) emptyList()
        else BalloonBoxEngine.balloons(board, state).let { b -> broken.balloons.flatMap { b.cells[it] } }
    }

    ZoomableBoard(
        cols = cols,
        rows = rows,
        resetKey = puzzle.id,
        modifier = modifier,
        onTapCell = { col, row -> onEdit.value?.invoke(col, row) },
        onTapPrecise = if (editing) null else { x, y ->
            BalloonBoxEngine.wallAt(board, x, y)?.let { key ->
                onApply.value(mapOf(key to if (valuesState.value[key] == 1) 0 else 1))
            }
        },
        // ZoomableBoard reports (col, row); the stroke works in (row, col), like the keys.
        onDrawStart = if (editing) null else { cell -> drag.start(cell?.let { (c, r) -> r to c }) },
        onDrawTo = if (editing) null else { cell ->
            drag.moveTo(cell?.let { (c, r) -> r to c }, valuesState.value) { onApply.value(it) }
        },
        onDrawEnd = if (editing) null else { { drag.end() } },
    ) { cell ->
        drawRect(PAPER, Offset.Zero, Size(cols * cell, rows * cell))
        selectedCell?.let { (r, c) -> drawRect(SELECT_FILL, Offset(c * cell, r * cell), Size(cell, cell)) }
        drawBalloonBoxGrid(board, if (editing) null else state, cell, broken?.numbers.orEmpty())
        for ((r, c) in badBalloonCells) drawRect(ERROR_FILL, Offset(c * cell, r * cell), Size(cell, cell))
        broken?.cells?.forEach { (r, c) -> drawRect(ERROR_FILL, Offset(c * cell, r * cell), Size(cell, cell)) }

        if (!editing) {
            val w = cell * 0.12f
            fun segment(r1: Int, c1: Int, r2: Int, c2: Int) {
                val bad = broken != null && ((r1 to c1) in broken.cells || (r2 to c2) in broken.cells)
                val a = Offset((c1 + 0.5f) * cell, (r1 + 0.5f) * cell)
                val b = Offset((c2 + 0.5f) * cell, (r2 + 0.5f) * cell)
                if (bad) drawLine(ERROR, a, b, strokeWidth = w, cap = StrokeCap.Round)
                else drawPlayerLine(STRING, a, b, strokeWidth = w, cap = StrokeCap.Round)
            }
            for (r in 0 until rows) for (c in 0 until cols - 1) if (state.lineH[r][c] == 1) segment(r, c, r, c + 1)
            for (r in 0 until rows - 1) for (c in 0 until cols) if (state.lineV[r][c] == 1) segment(r, c, r + 1, c)
        }

        for ((r, c) in problemCells) {
            val inset = cell * 0.1f
            drawRect(ERROR, Offset(c * cell + inset, r * cell + inset), Size(cell - 2 * inset, cell - 2 * inset),
                style = Stroke(width = 2.dp.toPx()))
        }
    }
}

/**
 * The printed board: grey cells in ROOM_SHADE, dashed grid lines, the frame, thick balloon
 * edges (grey against white, plus [state]'s walls) and the numbers ([badNumbers] red).
 * Shared with the batch thumbnail.
 */
fun DrawScope.drawBalloonBoxGrid(
    board: BalloonBoxEngine.Board,
    state: BalloonBoxEngine.State?,
    cell: Float,
    badNumbers: Set<Pair<Int, Int>> = emptySet(),
    thick: Float = 3.dp.toPx(),
    numbers: Boolean = true,
) {
    val rows = board.rows
    val cols = board.cols
    for (r in 0 until rows) for (c in 0 until cols) {
        if (board.isGrey(r, c)) drawRect(BoardColors.ROOM_SHADE, Offset(c * cell, r * cell), Size(cell, cell))
    }
    val dash = PathEffect.dashPathEffect(floatArrayOf(cell * 0.08f, cell * 0.08f))
    val thin = maxOf(1f, thick / 3f)
    for (i in 1 until rows) drawLine(DASH, Offset(0f, i * cell), Offset(cols * cell, i * cell), strokeWidth = thin, pathEffect = dash)
    for (i in 1 until cols) drawLine(DASH, Offset(i * cell, 0f), Offset(i * cell, rows * cell), strokeWidth = thin, pathEffect = dash)
    for (r in 0 until rows) for (c in 0 until cols) {
        val g = board.isGrey(r, c)
        if (r + 1 < rows) {
            val gb = board.isGrey(r + 1, c)
            if (g != gb || (g && gb && state?.wallH?.get(r)?.get(c) == 1)) {
                drawLine(INK, Offset(c * cell, (r + 1) * cell), Offset((c + 1) * cell, (r + 1) * cell), strokeWidth = thick, cap = StrokeCap.Square)
            }
        }
        if (c + 1 < cols) {
            val gr = board.isGrey(r, c + 1)
            if (g != gr || (g && gr && state?.wallV?.get(r)?.get(c) == 1)) {
                drawLine(INK, Offset((c + 1) * cell, r * cell), Offset((c + 1) * cell, (r + 1) * cell), strokeWidth = thick, cap = StrokeCap.Square)
            }
        }
    }
    drawRect(INK, Offset.Zero, Size(cols * cell, rows * cell), style = Stroke(width = thick))
    if (!numbers) return
    for (r in 0 until rows) for (c in 0 until cols) {
        val n = board.value(r, c)
        if (n <= 0) continue
        val bad = (r to c) in badNumbers
        val paint = android.graphics.Paint().apply {
            color = (if (bad) ERROR else themed(Color.Black)).toArgb()
            textSize = cell * (if (n >= 10) 0.48f else 0.6f)
            textAlign = android.graphics.Paint.Align.CENTER
            isAntiAlias = true
            isFakeBoldText = bad
        }
        val y = (r + 0.5f) * cell - (paint.ascent() + paint.descent()) / 2
        drawContext.canvas.nativeCanvas.drawText(n.toString(), (c + 0.5f) * cell, y, paint)
    }
}
