package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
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
import com.puzzleplatform.player.puzzle.CountryRoadEngine
import com.puzzleplatform.player.puzzle.DumbbellEngine
import kotlin.math.abs
import com.puzzleplatform.player.ui.theme.themed

private val LINE_THIN: Color get() = themed(Color(0xFF555555))
private val LINE_THICK: Color get() = themed(Color.Black)
private val MARK: Color get() = themed(Color(0xFF888888))
private val INK: Color get() = themed(Color(0xFF222222))
private val PREVIEW = Color(0xFF4A90D9)
private val ERROR = Color(0xFFD32F2F)
private val BAD_ROOM = Color(0xFFFDE0E0)
private val SELECT_FILL: Color get() = themed(Color(0xFFFFF3C4))

/** Country Road's walls and border over dashed thin lines, as Dumbbell prints them. */
internal fun DrawScope.drawDumbbellGrid(board: CountryRoadEngine.Board, cell: Float, left: Float = 0f, top: Float = 0f) {
    val rows = board.rows
    val cols = board.cols
    val thin = 1.dp.toPx()
    val thick = 3.dp.toPx()
    val dash = PathEffect.dashPathEffect(floatArrayOf(cell * 0.08f, cell * 0.08f))
    for (r in 0..rows) for (c in 0 until cols) {
        val wall = r == 0 || r == rows || board.wallBelow(r - 1, c)
        drawLine(if (wall) LINE_THICK else LINE_THIN, Offset(left + c * cell, top + r * cell),
            Offset(left + (c + 1) * cell, top + r * cell), strokeWidth = if (wall) thick else thin,
            cap = StrokeCap.Square, pathEffect = if (wall) null else dash)
    }
    for (r in 0 until rows) for (c in 0..cols) {
        val wall = c == 0 || c == cols || board.wallRight(r, c - 1)
        drawLine(if (wall) LINE_THICK else LINE_THIN, Offset(left + c * cell, top + r * cell),
            Offset(left + c * cell, top + (r + 1) * cell), strokeWidth = if (wall) thick else thin,
            cap = StrokeCap.Square, pathEffect = if (wall) null else dash)
    }
}

/** A dumbbell: a bar between its end cells' centres and a filled circle on each. */
internal fun DrawScope.drawDumbbell(
    d: DumbbellEngine.Dumbbell,
    cell: Float,
    color: Color,
    bad: Set<Pair<Int, Int>> = emptySet(),
    left: Float = 0f,
    top: Float = 0f,
) {
    val a = Offset(left + (d.c1 + 0.5f) * cell, top + (d.r1 + 0.5f) * cell)
    val b = Offset(left + (d.c2 + 0.5f) * cell, top + (d.r2 + 0.5f) * cell)
    drawLine(color, a, b, strokeWidth = cell * 0.12f)
    for ((end, at) in listOf((d.r1 to d.c1) to a, (d.r2 to d.c2) to b)) {
        drawCircle(color, cell * 0.3f, at)
        val isBad = end in bad
        drawCircle(if (isBad) ERROR else themed(Color.White), cell * 0.3f, at,
            style = Stroke(if (isBad) 2.5.dp.toPx() else 1.dp.toPx()))
    }
}

/**
 * Compose Canvas renderer for Dumbbell (puzzle type 57), the analog of
 * frontend/src/components/DumbbellBoard.tsx.
 *
 * A drag places a dumbbell between its first and last cell, snapped onto the row or column
 * it mostly moves along (previewed while dragging; fewer than 3 cells places nothing; one it
 * overlaps is replaced). A tap removes the dumbbell there, or toggles the cell's ×. Changes
 * go to [onApplyChanges] (PlayViewModel.putUserValues). With [liveValidate] on, rooms with
 * stray circles are tinted, wrong numbers are red, and so are touching circles and cells
 * covered twice.
 *
 * The Admin review editor passes [onEditTap] (fractional cell coordinates): taps go there
 * and the drag is off; [selectedCell] / [problemCells] are drawn.
 */
@Composable
fun DumbbellBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    onApplyChanges: (Map<String, Int>) -> Unit,
    modifier: Modifier = Modifier,
    liveValidate: Boolean = false,
    onEditTap: ((x: Float, y: Float) -> Unit)? = null,
    selectedCell: Pair<Int, Int>? = null,
    problemCells: Set<Pair<Int, Int>> = emptySet(),
) {
    val board = remember(puzzle.id, puzzle.canonRepr) { DumbbellEngine.parseBoard(puzzle) }
    val rows = board.rows
    val cols = board.cols
    if (rows == 0 || cols == 0) return

    val valuesState = rememberUpdatedState(userValues)
    val onApply = rememberUpdatedState(onApplyChanges)
    val onEdit = rememberUpdatedState(onEditTap)
    val editing = onEditTap != null
    // The drag's first cell and its snapped last cell, (row, col).
    var from by remember(puzzle.id) { mutableStateOf<Pair<Int, Int>?>(null) }
    var to by remember(puzzle.id) { mutableStateOf<Pair<Int, Int>?>(null) }
    val roomIds = remember(board) { CountryRoadEngine.rooms(board).first }
    val broken = remember(board, userValues, liveValidate) {
        if (liveValidate) DumbbellEngine.brokenClues(board, userValues) else null
    }
    val dumbbells = remember(board, userValues) { DumbbellEngine.dumbbells(board, userValues) }
    val marks = remember(board, userValues) { DumbbellEngine.marks(board, userValues) }

    fun snap(start: Pair<Int, Int>, cell: Pair<Int, Int>): Pair<Int, Int> =
        if (abs(cell.first - start.first) >= abs(cell.second - start.second)) cell.first to start.second
        else start.first to cell.second

    ZoomableBoard(
        cols = cols,
        rows = rows,
        resetKey = puzzle.id,
        modifier = modifier,
        onTapCell = { col, row ->
            if (onEdit.value == null) onApply.value(DumbbellEngine.tapChanges(board, valuesState.value, row, col))
        },
        onTapPrecise = if (editing) { x, y -> onEdit.value?.invoke(x, y) } else null,
        // ZoomableBoard reports (col, row).
        onDrawStart = if (editing) null else { cell ->
            from = cell?.let { (c, r) -> r to c }
            to = from
        },
        onDrawTo = if (editing) null else { cell ->
            val start = from
            if (start != null && cell != null) to = snap(start, cell.second to cell.first)
        },
        onDrawEnd = if (editing) null else {
            {
                val a = from
                val b = to
                from = null
                to = null
                if (a != null && b != null && a != b) {
                    val d = DumbbellEngine.Dumbbell(a.first, a.second, b.first, b.second)
                    onApply.value(DumbbellEngine.placeChanges(board, valuesState.value, d))
                }
            }
        },
    ) { cell ->
        drawRect(themed(Color.White), Offset.Zero, Size(cols * cell, rows * cell))
        if (broken != null && broken.rooms.isNotEmpty()) {
            for (r in 0 until rows) for (c in 0 until cols) {
                if (roomIds[r][c] in broken.rooms) drawRect(BAD_ROOM, Offset(c * cell, r * cell), Size(cell, cell))
            }
        }
        selectedCell?.let { (r, c) -> drawRect(SELECT_FILL, Offset(c * cell, r * cell), Size(cell, cell)) }
        drawDumbbellGrid(board, cell)

        for (r in 0 until rows) for (c in 0 until cols) {
            if (marks[r][c] != 1) continue
            val center = Offset((c + 0.5f) * cell, (r + 0.5f) * cell)
            val d = cell * 0.16f
            drawLine(MARK, center + Offset(-d, -d), center + Offset(d, d), strokeWidth = 2.dp.toPx())
            drawLine(MARK, center + Offset(-d, d), center + Offset(d, -d), strokeWidth = 2.dp.toPx())
        }
        for ((r, c) in broken?.cells.orEmpty()) {
            val inset = cell * 0.06f
            drawRect(ERROR, Offset(c * cell + inset, r * cell + inset), Size(cell - 2 * inset, cell - 2 * inset),
                style = Stroke(width = 2.dp.toPx()))
        }
        for (d in dumbbells) drawDumbbell(d, cell, INK, broken?.circles.orEmpty())
        val a = from
        val b = to
        if (a != null && b != null) {
            val preview = DumbbellEngine.Dumbbell(a.first, a.second, b.first, b.second)
            if (preview.cells() != null) drawDumbbell(preview, cell, PREVIEW)
        }

        // Room numbers on top, top-left as printed, with a white halo over a circle.
        for (r in 0 until rows) for (c in 0 until cols) {
            val n = board.number(r, c)
            if (n <= 0) continue
            val bad = broken?.numbers?.contains(r to c) == true
            val x = c * cell + cell * 0.1f
            val halo = android.graphics.Paint().apply {
                color = themed(Color.White).toArgb()
                textSize = cell * 0.42f
                isAntiAlias = true
                style = android.graphics.Paint.Style.STROKE
                strokeWidth = cell * 0.08f
            }
            val y = r * cell - halo.fontMetrics.ascent + cell * 0.04f
            val paint = android.graphics.Paint().apply {
                color = (if (bad) ERROR else themed(Color.Black)).toArgb()
                textSize = cell * 0.42f
                isAntiAlias = true
                isFakeBoldText = bad
            }
            drawContext.canvas.nativeCanvas.drawText(n.toString(), x, y, halo)
            drawContext.canvas.nativeCanvas.drawText(n.toString(), x, y, paint)
        }

        for ((r, c) in problemCells) {
            val inset = cell * 0.1f
            drawRect(ERROR, Offset(c * cell + inset, r * cell + inset), Size(cell - 2 * inset, cell - 2 * inset),
                style = Stroke(width = 2.dp.toPx()))
        }
    }
}
