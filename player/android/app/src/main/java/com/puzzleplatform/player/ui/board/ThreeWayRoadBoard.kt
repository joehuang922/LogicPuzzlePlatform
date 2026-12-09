package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.ThreeWayRoadAuthoring
import com.puzzleplatform.player.puzzle.ThreeWayRoadEngine
import com.puzzleplatform.player.ui.theme.themed

private val LINE_THIN: Color get() = themed(Color(0xFF444444))
private val BORDER: Color get() = themed(Color(0xFF111111))
// Tetro Chain K's colours: no rooms to keep visible, so a dark fill.
private val SHADE: Color get() = themed(Color(0xFF555555))
private val DOT_COLOR: Color get() = themed(Color(0xFF777777))
private val ERROR = Color(0xFFD32F2F)
private val TRIANGLE: Color get() = themed(Color(0xFF111111))

/** An outlined ▽ centred in cell (r, c), as the web board draws it. */
internal fun DrawScope.drawThreeWayRoadTriangle(r: Int, c: Int, cell: Float, left: Float = 0f, top: Float = 0f) {
    val cx = left + (c + 0.5f) * cell
    val cy = top + (r + 0.5f) * cell
    val half = cell * 0.3f
    val y0 = cy - half * 0.8f
    val path = Path().apply {
        moveTo(cx - half, y0)
        lineTo(cx + half, y0)
        lineTo(cx, cy + half * 0.95f)
        close()
    }
    drawPath(path, themed(Color.White))
    drawPath(path, TRIANGLE, style = Stroke(maxOf(1f, cell * 0.05f)))
}

/**
 * Compose Canvas renderer for Three-way Road (puzzle type 56), the analog of
 * frontend/src/components/ThreeWayRoadBoard.tsx.
 *
 * Input is the shared shade/mark tap cycle ([onTapCell] -> PlayViewModel.tapShadeCell):
 * unset -> shaded -> dot; ▽ cells take no input ([ThreeWayRoadEngine.shadeGroup]). Circles
 * are drawn on top with Kuralin's [drawKuralinCircle]. With [liveValidate] on, a circle the
 * decided cells already break is outlined red, and so is a white cell whose neighbour count
 * can't come out right or a 2x2 of white cells.
 *
 * The Admin review editor passes [onTapPoint]: taps snap to the nearest half-cell point
 * (doubled (dr, dc), cell centres included) and go there instead, and [problemCells] are
 * drawn.
 */
@Composable
fun ThreeWayRoadBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    onTapCell: (col: Int, row: Int) -> Unit,
    modifier: Modifier = Modifier,
    liveValidate: Boolean = false,
    onTapPoint: ((dr: Int, dc: Int) -> Unit)? = null,
    problemCells: Set<Pair<Int, Int>> = emptySet(),
) {
    val board = remember(puzzle.id, puzzle.canonRepr) { ThreeWayRoadEngine.parseBoard(puzzle) }
    val rows = board.rows
    val cols = board.cols
    if (rows == 0 || cols == 0) return

    val valuesState = rememberUpdatedState(userValues)
    val onTap = rememberUpdatedState(onTapCell)
    val onPoint = rememberUpdatedState(onTapPoint)
    val broken = remember(board, userValues, liveValidate) {
        if (liveValidate) ThreeWayRoadEngine.brokenClues(board, userValues) else null
    }

    ZoomableBoard(
        cols = cols,
        rows = rows,
        resetKey = puzzle.id,
        modifier = modifier,
        onTapCell = { col, row -> if (onPoint.value == null) onTap.value(col, row) },
        onTapPrecise = { fx, fy ->
            val cb = onPoint.value ?: return@ZoomableBoard
            ThreeWayRoadAuthoring.nearestPoint(fx, fy, rows, cols)?.let { (dr, dc) -> cb(dr, dc) }
        },
    ) { cell ->
        val values = valuesState.value
        drawRect(themed(Color.White), Offset.Zero, Size(cols * cell, rows * cell))
        for (r in 0 until rows) for (c in 0 until cols) {
            val at = Offset(c * cell, r * cell)
            if ((r to c) !in board.triangles) {
                when (values[ThreeWayRoadEngine.cellKey(c, r)]) {
                    ThreeWayRoadEngine.SHADED -> drawRect(SHADE, at, Size(cell, cell))
                    ThreeWayRoadEngine.DOT -> drawCircle(DOT_COLOR, cell * 0.08f, Offset((c + 0.5f) * cell, (r + 0.5f) * cell))
                }
            }
            if (broken?.cells?.contains(r to c) == true) {
                drawRect(ERROR, at + Offset(cell * 0.08f, cell * 0.08f), Size(cell * 0.84f, cell * 0.84f),
                    style = Stroke(2.dp.toPx()))
            }
        }
        val thin = 1.dp.toPx()
        for (i in 1 until rows) drawLine(LINE_THIN, Offset(0f, i * cell), Offset(cols * cell, i * cell), strokeWidth = thin)
        for (i in 1 until cols) drawLine(LINE_THIN, Offset(i * cell, 0f), Offset(i * cell, rows * cell), strokeWidth = thin)
        drawRect(BORDER, Offset.Zero, Size(cols * cell, rows * cell), style = Stroke(3.dp.toPx()))
        for ((r, c) in board.triangles) drawThreeWayRoadTriangle(r, c, cell)
        for ((r, c) in problemCells) {
            val inset = cell * 0.1f
            drawRect(ERROR, Offset(c * cell + inset, r * cell + inset), Size(cell - 2 * inset, cell - 2 * inset),
                style = Stroke(2.dp.toPx()))
        }
        board.circles.forEachIndexed { i, k -> drawKuralinCircle(k, cell, broken?.circles?.contains(i) == true) }
    }
}
