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
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.CountryRoadEngine
import com.puzzleplatform.player.puzzle.DotchiLoopEngine
import com.puzzleplatform.player.ui.theme.themed
import com.puzzleplatform.player.ui.theme.drawPlayerLine

private val PAPER: Color get() = themed(Color.White)
private val INK: Color get() = themed(Color(0xFF222222))
private val LINE_THIN: Color get() = themed(Color(0xFF555555))
private val LINE_THICK: Color get() = themed(Color.Black)
private val MARK: Color get() = themed(Color(0xFF888888))
private val LOOP: Color get() = themed(Color(0xFF333333))
private val ERROR = Color(0xFFD32F2F)

/**
 * Compose Canvas renderer for Dotchi Loop (puzzle type 77), the analog of
 * frontend/src/components/DotchiLoopBoard.tsx.
 *
 * Input is Country Road's: a drag draws the loop between cell centres ([LoopStroke]; changes go
 * to [onApplyChanges]), a tap cycles an empty cell's mark none -> × -> • through the shared
 * shade/mark cycle ([onTapCell] -> PlayViewModel.tapShadeCell). With [liveValidate] on, circles
 * the loop already breaks, branches and a loop closed too early are red.
 *
 * The Admin review editor passes [onEditTap] (fractional cell coordinates): taps go there and
 * the drag is off; [problemCells] are framed.
 */
@Composable
fun DotchiLoopBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    onTapCell: (col: Int, row: Int) -> Unit,
    onApplyChanges: (Map<String, Int>) -> Unit,
    modifier: Modifier = Modifier,
    liveValidate: Boolean = false,
    onEditTap: ((x: Float, y: Float) -> Unit)? = null,
    problemCells: Set<Pair<Int, Int>> = emptySet(),
) {
    val board = remember(puzzle.id, puzzle.canonRepr) { DotchiLoopEngine.parseBoard(puzzle) }
    val rows = board.rows
    val cols = board.cols
    if (rows == 0 || cols == 0) return

    val valuesState = rememberUpdatedState(userValues)
    val onTap = rememberUpdatedState(onTapCell)
    val onApply = rememberUpdatedState(onApplyChanges)
    val onEdit = rememberUpdatedState(onEditTap)
    val editing = onEditTap != null
    val drag = remember(puzzle.id) { LoopStroke() }
    val broken = remember(board, userValues, liveValidate) {
        if (liveValidate) DotchiLoopEngine.brokenClues(board, userValues) else null
    }

    ZoomableBoard(
        cols = cols,
        rows = rows,
        resetKey = puzzle.id,
        modifier = modifier,
        onTapCell = { col, row -> if (onEdit.value == null) onTap.value(col, row) },
        onTapPrecise = if (editing) { x, y -> onEdit.value?.invoke(x, y) } else null,
        // ZoomableBoard reports (col, row); the stroke works in (row, col), like the keys.
        onDrawStart = if (editing) null else { cell -> drag.start(cell?.let { (c, r) -> r to c }) },
        onDrawTo = if (editing) null else { cell ->
            drag.moveTo(cell?.let { (c, r) -> r to c }, valuesState.value) { onApply.value(it) }
        },
        onDrawEnd = if (editing) null else { { drag.end() } },
    ) { cell ->
        val values = valuesState.value
        drawRect(PAPER, Offset.Zero, Size(cols * cell, rows * cell))
        val thin = 1.dp.toPx()
        val thick = 3.dp.toPx()
        val dash = PathEffect.dashPathEffect(floatArrayOf(cell * 0.085f, cell * 0.085f))
        for (r in 0..rows) for (c in 0 until cols) {
            val wall = r == 0 || r == rows || board.wallBelow(r - 1, c)
            drawLine(if (wall) LINE_THICK else LINE_THIN, Offset(c * cell, r * cell), Offset((c + 1) * cell, r * cell),
                strokeWidth = if (wall) thick else thin, cap = if (wall) StrokeCap.Square else StrokeCap.Butt,
                pathEffect = if (wall) null else dash)
        }
        for (r in 0 until rows) for (c in 0..cols) {
            val wall = c == 0 || c == cols || board.wallRight(r, c - 1)
            drawLine(if (wall) LINE_THICK else LINE_THIN, Offset(c * cell, r * cell), Offset(c * cell, (r + 1) * cell),
                strokeWidth = if (wall) thick else thin, cap = if (wall) StrokeCap.Square else StrokeCap.Butt,
                pathEffect = if (wall) null else dash)
        }

        for (r in 0 until rows) for (c in 0 until cols) {
            val kind = board.number(r, c)
            if (kind != DotchiLoopEngine.WHITE && kind != DotchiLoopEngine.BLACK) continue
            val ink = if (broken != null && (r to c) in broken.circles) ERROR else INK
            val center = Offset((c + 0.5f) * cell, (r + 0.5f) * cell)
            drawCircle(if (kind == DotchiLoopEngine.WHITE) PAPER else ink, cell * 0.36f, center)
            drawCircle(ink, cell * 0.36f, center, style = Stroke(width = 1.5.dp.toPx()))
        }

        // Marks under the loop.
        for (r in 0 until rows) for (c in 0 until cols) {
            val center = Offset((c + 0.5f) * cell, (r + 0.5f) * cell)
            when (values[CountryRoadEngine.cellKey(c, r)]) {
                CountryRoadEngine.CROSS -> {
                    val d = cell * 0.16f
                    drawLine(MARK, center + Offset(-d, -d), center + Offset(d, d), strokeWidth = 2.dp.toPx())
                    drawLine(MARK, center + Offset(-d, d), center + Offset(d, -d), strokeWidth = 2.dp.toPx())
                }
                CountryRoadEngine.DOT -> drawCircle(MARK, cell * 0.09f, center)
            }
        }

        fun segment(key: String, r: Int, c: Int, r2: Int, c2: Int) {
            if (values[key] != 1) return
            val from = Offset((c + 0.5f) * cell, (r + 0.5f) * cell)
            val to = Offset((c2 + 0.5f) * cell, (r2 + 0.5f) * cell)
            if (broken != null && key in broken.segments) drawLine(ERROR, from, to, strokeWidth = cell * 0.12f, cap = StrokeCap.Round)
            else drawPlayerLine(LOOP, from, to, strokeWidth = cell * 0.12f, cap = StrokeCap.Round)
        }
        for (r in 0 until rows) for (c in 0 until cols) {
            if (c < cols - 1) segment(CountryRoadEngine.hKey(r, c), r, c, r, c + 1)
            if (r < rows - 1) segment(CountryRoadEngine.vKey(r, c), r, c, r + 1, c)
        }

        for ((r, c) in problemCells) {
            val inset = cell * 0.1f
            drawRect(ERROR, Offset(c * cell + inset, r * cell + inset), Size(cell - 2 * inset, cell - 2 * inset),
                style = Stroke(width = 2.dp.toPx()))
        }
    }
}
