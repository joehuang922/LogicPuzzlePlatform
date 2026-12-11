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
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.FakeArrowEngine
import com.puzzleplatform.player.ui.theme.drawPlayerLine
import com.puzzleplatform.player.ui.theme.themed

private val PAPER: Color get() = themed(Color.White)
private val INK: Color get() = themed(Color(0xFF222222))
private val LINE_THIN: Color get() = themed(Color(0xFF555555))
private val MARK: Color get() = themed(Color(0xFF888888))
private val LOOP: Color get() = themed(Color(0xFF333333))
private val ERROR = Color(0xFFD32F2F)
private val BAD_ROOM = Color(0xFFFDE0E0)

/**
 * A block arrow like the print, centred on [center] in a box of side [size]: paper with an
 * ink outline, or solid ink when [painted] (a fake). Codes 1 up, 2 right, 3 down, 4 left.
 * Shared with [FakeArrowMiniBoard].
 */
fun DrawScope.drawFakeArrow(dir: Int, center: Offset, size: Float, painted: Boolean, error: Boolean = false) {
    val s = size / 2
    val pts = listOf(
        0f to -s, s * 0.8f to -s * 0.1f, s * 0.36f to -s * 0.1f, s * 0.36f to s,
        -s * 0.36f to s, -s * 0.36f to -s * 0.1f, -s * 0.8f to -s * 0.1f,
    )
    val path = androidx.compose.ui.graphics.Path().apply {
        pts.forEachIndexed { i, (x, y) -> if (i == 0) moveTo(center.x + x, center.y + y) else lineTo(center.x + x, center.y + y) }
        close()
    }
    rotate((dir - 1) * 90f, center) {
        drawPath(path, if (painted) INK else PAPER)
        drawPath(path, if (error) ERROR else INK, style = Stroke(width = size * if (error) 0.08f else 0.05f, join = StrokeJoin.Miter))
    }
}

/**
 * Compose Canvas renderer for Fake Arrow (puzzle type 61), the analog of
 * frontend/src/components/FakeArrowBoard.tsx.
 *
 * A drag draws the loop between cell centres ([LoopStroke], as Country Road). A tap cycles
 * the cell through the shared shade/mark cycle ([onTapCell] -> PlayViewModel.tapShadeCell):
 * on an arrow white -> black (fake, its cell [BoardColors.ROOM_SHADE]) -> • -> white, on a
 * plain cell none -> × -> •. With [liveValidate] on, arrows the input already breaks are
 * outlined red and segments at a branch are red.
 *
 * The Admin review editor passes [onEditTap] (fractional cell coordinates): taps go there
 * and the drag is off; [problemCells] are framed and [badRoomCells] tinted.
 */
@Composable
fun FakeArrowBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    onTapCell: (col: Int, row: Int) -> Unit,
    onApplyChanges: (Map<String, Int>) -> Unit,
    modifier: Modifier = Modifier,
    liveValidate: Boolean = false,
    onEditTap: ((x: Float, y: Float) -> Unit)? = null,
    problemCells: Set<Pair<Int, Int>> = emptySet(),
    badRoomCells: Set<Pair<Int, Int>> = emptySet(),
) {
    val board = remember(puzzle.id, puzzle.canonRepr) { FakeArrowEngine.parseBoard(puzzle) }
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
        if (liveValidate) FakeArrowEngine.brokenClues(board, userValues) else null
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
        for ((r, c) in badRoomCells) drawRect(BAD_ROOM, Offset(c * cell, r * cell), Size(cell, cell))
        for (r in 0 until rows) for (c in 0 until cols) {
            if (FakeArrowEngine.isArrow(board, r, c) && values[FakeArrowEngine.cellKey(c, r)] == FakeArrowEngine.SHADED) {
                drawRect(BoardColors.ROOM_SHADE, Offset(c * cell, r * cell), Size(cell, cell))
            }
        }

        val thin = 1.dp.toPx()
        val thick = 3.dp.toPx()
        val dash = PathEffect.dashPathEffect(floatArrayOf(cell * 0.08f, cell * 0.08f))
        for (r in 0..rows) for (c in 0 until cols) {
            val wall = r == 0 || r == rows || board.wallBelow(r - 1, c)
            drawLine(if (wall) INK else LINE_THIN, Offset(c * cell, r * cell), Offset((c + 1) * cell, r * cell),
                strokeWidth = if (wall) thick else thin, cap = StrokeCap.Square, pathEffect = if (wall) null else dash)
        }
        for (r in 0 until rows) for (c in 0..cols) {
            val wall = c == 0 || c == cols || board.wallRight(r, c - 1)
            drawLine(if (wall) INK else LINE_THIN, Offset(c * cell, r * cell), Offset(c * cell, (r + 1) * cell),
                strokeWidth = if (wall) thick else thin, cap = StrokeCap.Square, pathEffect = if (wall) null else dash)
        }

        // Arrows and marks under the loop.
        for (r in 0 until rows) for (c in 0 until cols) {
            val center = Offset((c + 0.5f) * cell, (r + 0.5f) * cell)
            val mark = values[FakeArrowEngine.cellKey(c, r)]
            if (FakeArrowEngine.isArrow(board, r, c)) {
                drawFakeArrow(board.number(r, c), center, cell * 0.72f, painted = mark == FakeArrowEngine.SHADED,
                    error = broken?.arrows?.contains(r to c) == true)
                if (mark == FakeArrowEngine.DOT) drawCircle(MARK, cell * 0.08f, Offset((c + 0.14f) * cell, (r + 0.14f) * cell))
                continue
            }
            when (mark) {
                FakeArrowEngine.SHADED -> {
                    val d = cell * 0.16f
                    drawLine(MARK, center + Offset(-d, -d), center + Offset(d, d), strokeWidth = 2.dp.toPx())
                    drawLine(MARK, center + Offset(-d, d), center + Offset(d, -d), strokeWidth = 2.dp.toPx())
                }
                FakeArrowEngine.DOT -> drawCircle(MARK, cell * 0.09f, center)
            }
        }

        val loopW = cell * 0.12f
        for (r in 0 until rows) for (c in 0 until cols - 1) {
            val key = FakeArrowEngine.hKey(r, c)
            if (values[key] == 1) {
                drawPlayerLine(if (broken?.segments?.contains(key) == true) ERROR else LOOP,
                    Offset((c + 0.5f) * cell, (r + 0.5f) * cell), Offset((c + 1.5f) * cell, (r + 0.5f) * cell),
                    strokeWidth = loopW, cap = StrokeCap.Round)
            }
        }
        for (r in 0 until rows - 1) for (c in 0 until cols) {
            val key = FakeArrowEngine.vKey(r, c)
            if (values[key] == 1) {
                drawPlayerLine(if (broken?.segments?.contains(key) == true) ERROR else LOOP,
                    Offset((c + 0.5f) * cell, (r + 0.5f) * cell), Offset((c + 0.5f) * cell, (r + 1.5f) * cell),
                    strokeWidth = loopW, cap = StrokeCap.Round)
            }
        }

        for ((r, c) in problemCells) {
            val inset = cell * 0.1f
            drawRect(ERROR, Offset(c * cell + inset, r * cell + inset), Size(cell - 2 * inset, cell - 2 * inset),
                style = Stroke(width = 2.dp.toPx()))
        }
    }
}
