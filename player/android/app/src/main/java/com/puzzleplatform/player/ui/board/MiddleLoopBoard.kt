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
import com.puzzleplatform.player.puzzle.MiddleLoopEngine
import com.puzzleplatform.player.ui.theme.drawPlayerLine
import com.puzzleplatform.player.ui.theme.themed

private val PAPER: Color get() = themed(Color.White)
private val INK: Color get() = themed(Color(0xFF222222))
private val GRID_LINE: Color get() = themed(Color(0xFF999999))
private val MARK: Color get() = themed(Color(0xFF888888))
private val LOOP: Color get() = themed(Color(0xFF333333))
private val ERROR = Color(0xFFD32F2F)

/**
 * Compose Canvas renderer for Middle Loop (puzzle type 76), the analog of
 * frontend/src/components/MiddleLoopBoard.tsx.
 *
 * Input is Country Road's: a drag draws the loop between cell centres ([LoopStroke]; changes go
 * to [onApplyChanges]), a tap cycles the cell's mark none -> × -> • through the shared
 * shade/mark cycle ([onTapCell] -> PlayViewModel.tapShadeCell). With [liveValidate] on, dots
 * that can't be a middle any more, branches and a loop closed too early are red.
 *
 * The Admin review editor passes [onTapPlace]: taps then snap to the nearest place for a dot
 * and go there instead, and the drag is off; [problemDots] are ringed.
 */
@Composable
fun MiddleLoopBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    onTapCell: (col: Int, row: Int) -> Unit,
    onApplyChanges: (Map<String, Int>) -> Unit,
    modifier: Modifier = Modifier,
    liveValidate: Boolean = false,
    onTapPlace: ((MiddleLoopEngine.Dot) -> Unit)? = null,
    problemDots: Set<MiddleLoopEngine.Dot> = emptySet(),
) {
    // Keyed on the canon too: the Admin review editor changes it under a stable id.
    val board = remember(puzzle.id, puzzle.canonRepr) { MiddleLoopEngine.parseBoard(puzzle) }
    val rows = board.rows
    val cols = board.cols
    if (rows == 0 || cols == 0) return

    // ZoomableBoard's gesture closures outlive recomposition, so read through state.
    val valuesState = rememberUpdatedState(userValues)
    val onTap = rememberUpdatedState(onTapCell)
    val onApply = rememberUpdatedState(onApplyChanges)
    val onPlace = rememberUpdatedState(onTapPlace)
    val editing = onTapPlace != null
    val drag = remember(puzzle.id) { LoopStroke() }
    val broken = remember(board, userValues, liveValidate) {
        if (liveValidate) MiddleLoopEngine.brokenClues(board, userValues) else null
    }

    ZoomableBoard(
        cols = cols,
        rows = rows,
        resetKey = puzzle.id,
        modifier = modifier,
        onTapCell = { col, row -> if (onPlace.value == null) onTap.value(col, row) },
        onTapPrecise = if (!editing) null else { x, y ->
            MiddleLoopEngine.nearestDotPlace(rows, cols, x, y)?.let { onPlace.value?.invoke(it) }
        },
        // ZoomableBoard reports (col, row); the stroke works in (row, col), like the keys.
        onDrawStart = if (editing) null else { cell -> drag.start(cell?.let { (c, r) -> r to c }) },
        onDrawTo = if (editing) null else { cell ->
            drag.moveTo(cell?.let { (c, r) -> r to c }, valuesState.value) { onApply.value(it) }
        },
        onDrawEnd = if (editing) null else { { drag.end() } },
    ) { cell ->
        val values = valuesState.value
        val area = Size(cols * cell, rows * cell)
        drawRect(PAPER, Offset.Zero, area)
        val thin = 1.dp.toPx()
        val dash = PathEffect.dashPathEffect(floatArrayOf(cell * 0.075f, cell * 0.075f))
        for (r in 1 until rows) drawLine(GRID_LINE, Offset(0f, r * cell), Offset(area.width, r * cell), thin, pathEffect = dash)
        for (c in 1 until cols) drawLine(GRID_LINE, Offset(c * cell, 0f), Offset(c * cell, area.height), thin, pathEffect = dash)
        drawRect(INK, Offset.Zero, area, style = Stroke(width = 2.dp.toPx()))

        for (dot in board.dots) {
            val center = Offset(dot.dc / 2f * cell, dot.dr / 2f * cell)
            drawCircle(if (broken != null && dot in broken.dots) ERROR else INK, cell * 0.18f, center)
            if (dot in problemDots) drawCircle(ERROR, cell * 0.3f, center, style = Stroke(width = 2.dp.toPx()))
        }

        // Marks under the loop.
        for (r in 0 until rows) for (c in 0 until cols) {
            val center = Offset((c + 0.5f) * cell, (r + 0.5f) * cell)
            when (values[MiddleLoopEngine.cellKey(c, r)]) {
                MiddleLoopEngine.CROSS -> {
                    val d = cell * 0.16f
                    drawLine(MARK, center + Offset(-d, -d), center + Offset(d, d), strokeWidth = 2.dp.toPx())
                    drawLine(MARK, center + Offset(-d, d), center + Offset(d, -d), strokeWidth = 2.dp.toPx())
                }
                MiddleLoopEngine.DOT -> drawCircle(MARK, cell * 0.09f, center)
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
            if (c < cols - 1) segment(MiddleLoopEngine.hKey(r, c), r, c, r, c + 1)
            if (r < rows - 1) segment(MiddleLoopEngine.vKey(r, c), r, c, r + 1, c)
        }
    }
}
