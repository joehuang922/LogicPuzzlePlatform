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
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.NikuzukeEngine
import com.puzzleplatform.player.puzzle.NikuzukeEngine.Cell
import kotlin.math.floor
import kotlin.math.hypot
import com.puzzleplatform.player.ui.theme.themed

/** The printed skeletons' mid-gray; SKELETON_COLOR in NikuzukeBoard.tsx. */
internal val NIKUZUKE_SKELETON: Color get() = themed(Color(0xFF9A9A9A))
private val GRID: Color get() = themed(Color(0xFF555555))
private val ERROR_FILL = Color(0x38D32F2F)
private val PROBLEM = Color(0xFFCC3333)

/** A drag enters a cell only this close to its centre (cells), as the web editor. */
private const val ENTER_RADIUS = 0.36f

/**
 * Compose Canvas renderer for Nikuzuke (puzzle type 54), the analog of
 * frontend/src/components/NikuzukeBoard.tsx: dashed grid, gray skeletons from cell
 * centre to cell centre, black clues over them, and the player's thick borders.
 *
 * Play: a tap snaps to the nearest interior grid line and toggles the border there
 * ([wallKeyAt], as Double Choco); two fingers pan / zoom. With [liveValidate] the cells
 * of settled blocks that break a rule are tinted red.
 *
 * The Admin review editor passes [onSetEdge] = null and one of: [onTapCell] (clue mode,
 * with [selectedCell] "col,row" outlined), or [onToggleSegment] (skeleton mode: a drag
 * from a cell centre to an 8-neighbour toggles the segment between them, chaining).
 * [problemCells] (row, col) are outlined dashed red.
 */
@Composable
fun NikuzukeBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    onSetEdge: ((key: String, on: Boolean) -> Unit)?,
    modifier: Modifier = Modifier,
    liveValidate: Boolean = false,
    onTapCell: ((col: Int, row: Int) -> Unit)? = null,
    onToggleSegment: ((a: Cell, b: Cell) -> Unit)? = null,
    selectedCell: String? = null,
    problemCells: Set<Pair<Int, Int>> = emptySet(),
) {
    val board = remember(puzzle.id, puzzle.canonRepr) { NikuzukeEngine.parseBoard(puzzle) }
    val rows = board.rows
    val cols = board.cols
    if (rows == 0 || cols == 0 || board.cells.any { it.size != cols }) return
    val segments = remember(board) { NikuzukeEngine.segments(board) }
    val walls = NikuzukeEngine.walls(board, userValues)
    val broken = if (liveValidate) NikuzukeEngine.brokenCells(board, walls) else emptySet()

    val valuesState = rememberUpdatedState(userValues)
    val onSet = rememberUpdatedState(onSetEdge)
    val onTap = rememberUpdatedState(onTapCell)
    val onToggle = rememberUpdatedState(onToggleSegment)
    // The skeleton drag's last cell (centre reached), held across gesture callbacks.
    val drag = remember { arrayOfNulls<Cell>(1) }

    fun near(fx: Float, fy: Float, radius: Float): Cell? {
        val c = floor(fx).toInt()
        val r = floor(fy).toInt()
        if (r !in 0 until rows || c !in 0 until cols) return null
        return if (hypot(fx - c - 0.5f, fy - r - 0.5f) <= radius) Cell(r, c) else null
    }

    ZoomableBoard(
        cols = cols,
        rows = rows,
        resetKey = puzzle.id,
        modifier = modifier,
        onTapCell = { col, row -> onTap.value?.invoke(col, row) },
        onTapPrecise = if (onSetEdge == null) null else { fx, fy ->
            val key = wallKeyAt(fx, fy, rows, cols) ?: return@ZoomableBoard
            onSet.value?.invoke(key, valuesState.value[key] != 1)
        },
        onDrawStartPrecise = if (onToggleSegment == null) null else { fx, fy -> drag[0] = near(fx, fy, 1f) },
        onDrawToPrecise = if (onToggleSegment == null) null else { fx, fy ->
            val last = drag[0]
            val cell = near(fx, fy, ENTER_RADIUS)
            if (last == null) {
                drag[0] = cell
            } else if (cell != null && cell != last && NikuzukeEngine.isStep(last, cell)) {
                onToggle.value?.invoke(last, cell)
                drag[0] = cell
            }
        },
        onDrawEnd = if (onToggleSegment == null) null else { { drag[0] = null } },
    ) { cell ->
        drawRect(themed(Color.White), Offset.Zero, Size(cols * cell, rows * cell))
        for (p in broken) drawRect(ERROR_FILL, Offset(p.c * cell, p.r * cell), Size(cell, cell))
        drawNikuzukeSkeletons(segments, cell)
        drawNikuzukeGrid(rows, cols, cell)

        val thick = 3.dp.toPx()
        for (r in 0 until rows - 1) for (c in 0 until cols) {
            if (walls.h[r][c] == 1) drawLine(themed(Color.Black), Offset(c * cell, (r + 1) * cell), Offset((c + 1) * cell, (r + 1) * cell), thick, StrokeCap.Square)
        }
        for (r in 0 until rows) for (c in 0 until cols - 1) {
            if (walls.v[r][c] == 1) drawLine(themed(Color.Black), Offset((c + 1) * cell, r * cell), Offset((c + 1) * cell, (r + 1) * cell), thick, StrokeCap.Square)
        }
        for (r in 0 until rows) for (c in 0 until cols) {
            val v = board.cells[r][c]
            if (v > 0) drawNikuzukeClue(v, c, r, cell)
        }
        val inset = cell * 0.08f
        val dashed = PathEffect.dashPathEffect(floatArrayOf(cell * 0.1f, cell * 0.06f))
        for ((r, c) in problemCells) {
            drawRect(
                PROBLEM,
                Offset(c * cell + inset, r * cell + inset),
                Size(cell - 2 * inset, cell - 2 * inset),
                style = Stroke(width = 2.dp.toPx(), pathEffect = dashed),
            )
        }
        drawCellSelection(selectedCell, cell)
    }
}

/** Skeleton segments, thick gray centre to centre (shared with the mini board). */
internal fun DrawScope.drawNikuzukeSkeletons(
    segments: List<NikuzukeEngine.Segment>,
    cell: Float,
    left: Float = 0f,
    top: Float = 0f,
) {
    val width = cell * 0.2f
    for (s in segments) {
        drawLine(
            NIKUZUKE_SKELETON,
            Offset(left + (s.a.c + 0.5f) * cell, top + (s.a.r + 0.5f) * cell),
            Offset(left + (s.b.c + 0.5f) * cell, top + (s.b.r + 0.5f) * cell),
            width,
            StrokeCap.Butt,
        )
    }
    // Fill the joints (a polyline's miter on web) with squares at shared centres.
    val degree = HashMap<Cell, Int>()
    for (s in segments) {
        degree[s.a] = (degree[s.a] ?: 0) + 1
        degree[s.b] = (degree[s.b] ?: 0) + 1
    }
    for ((p, d) in degree) {
        if (d < 2) continue
        drawCircle(NIKUZUKE_SKELETON, width / 2, Offset(left + (p.c + 0.5f) * cell, top + (p.r + 0.5f) * cell))
    }
}

/** Dashed inner lines and the thick frame. */
private fun DrawScope.drawNikuzukeGrid(rows: Int, cols: Int, cell: Float) {
    val thin = 1.dp.toPx()
    val dash = PathEffect.dashPathEffect(floatArrayOf(cell * 0.075f, cell * 0.075f))
    for (r in 1 until rows) drawLine(GRID, Offset(0f, r * cell), Offset(cols * cell, r * cell), thin, pathEffect = dash)
    for (c in 1 until cols) drawLine(GRID, Offset(c * cell, 0f), Offset(c * cell, rows * cell), thin, pathEffect = dash)
    drawRect(themed(Color.Black), Offset.Zero, Size(cols * cell, rows * cell), style = Stroke(3.dp.toPx(), join = StrokeJoin.Miter))
}

private fun DrawScope.drawNikuzukeClue(value: Int, col: Int, row: Int, cell: Float) {
    val paint = android.graphics.Paint().apply {
        color = android.graphics.Color.BLACK
        textSize = cell * if (value >= 10) 0.48f else 0.6f
        textAlign = android.graphics.Paint.Align.CENTER
        isAntiAlias = true
    }
    val fm = paint.fontMetrics
    drawContext.canvas.nativeCanvas.drawText(
        value.toString(),
        col * cell + cell / 2,
        row * cell + cell / 2 - (fm.ascent + fm.descent) / 2,
        paint,
    )
}
