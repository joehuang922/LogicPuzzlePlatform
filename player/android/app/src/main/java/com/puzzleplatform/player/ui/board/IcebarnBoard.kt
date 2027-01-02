package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.CountryRoadEngine
import com.puzzleplatform.player.puzzle.IcebarnEngine
import com.puzzleplatform.player.puzzle.IcebarnEngine.Opening
import com.puzzleplatform.player.puzzle.IcebarnEngine.Side
import com.puzzleplatform.player.ui.theme.themed
import com.puzzleplatform.player.ui.theme.drawPlayerLine

private val PAPER: Color get() = themed(Color.White)
private val INK: Color get() = themed(Color(0xFF222222))
private val LINE_THIN: Color get() = themed(Color(0xFF555555))
private val LINE_THICK: Color get() = themed(Color.Black)
private val MARK: Color get() = themed(Color(0xFF888888))
private val LOOP: Color get() = themed(Color(0xFF333333))
private val ICE: Color get() = themed(Color(0xFFD9D9D9))
private val ERROR = Color(0xFFD32F2F)
private val ERROR_ICE = Color(0xFFFDE0E0)
private val DIRECTION = Color(0xFF1E88E5)

/** Room around the grid, in cells, for the IN and OUT tags. */
private const val PAD_CELLS = 1.1f

/**
 * Compose Canvas renderer for Icebarn (puzzle type 79), the analog of
 * frontend/src/components/IcebarnBoard.tsx.
 *
 * Input is Country Road's: a drag draws the line between cell centres ([LoopStroke]; changes go
 * to [onApplyChanges]), a tap cycles a cell's mark none -> × -> • through the shared shade/mark
 * cycle ([onTapCell] -> PlayViewModel.tapShadeCell). [showDirection] puts an arrowhead on every
 * segment whose direction IN, OUT or an arrow settles. With [liveValidate] on, what the line
 * already breaks is red.
 *
 * The Admin review editor passes [onEditTap] (fractional cell coordinates, the margin
 * included): taps go there and the drag is off; [problemCells] are framed.
 */
@Composable
fun IcebarnBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    onTapCell: (col: Int, row: Int) -> Unit,
    onApplyChanges: (Map<String, Int>) -> Unit,
    modifier: Modifier = Modifier,
    showDirection: Boolean = false,
    liveValidate: Boolean = false,
    onEditTap: ((x: Float, y: Float) -> Unit)? = null,
    problemCells: Set<Pair<Int, Int>> = emptySet(),
) {
    val board = remember(puzzle.id, puzzle.canonRepr) { IcebarnEngine.parseBoard(puzzle) }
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
        if (liveValidate) IcebarnEngine.brokenClues(board, IcebarnEngine.line(board, userValues)) else null
    }
    val directions = remember(board, userValues, showDirection) {
        if (showDirection) IcebarnEngine.knownDirections(board, IcebarnEngine.line(board, userValues)) else emptyList()
    }

    ZoomableBoard(
        cols = cols,
        rows = rows,
        resetKey = puzzle.id,
        modifier = modifier,
        padCells = PAD_CELLS,
        onTapCell = { _, _ -> },
        // Taps come with fractions so that one on a tag in the margin isn't on the cell by it.
        onTapPrecise = { x, y ->
            val edit = onEdit.value
            if (edit != null) edit(x, y)
            else if (x >= 0 && y >= 0 && x < cols && y < rows) onTap.value(x.toInt(), y.toInt())
        },
        // ZoomableBoard reports (col, row); the stroke works in (row, col), like the keys.
        onDrawStart = if (editing) null else { cell -> drag.start(cell?.let { (c, r) -> r to c }) },
        onDrawTo = if (editing) null else { cell ->
            drag.moveTo(cell?.let { (c, r) -> r to c }, valuesState.value) { onApply.value(it) }
        },
        onDrawEnd = if (editing) null else { { drag.end() } },
    ) { cell ->
        val values = valuesState.value
        val pad = PAD_CELLS * cell
        drawRect(PAPER, Offset(-pad, -pad), Size(cols * cell + 2 * pad, rows * cell + 2 * pad))
        for (r in 0 until rows) for (c in 0 until cols) {
            if (board.isIce(r, c)) {
                drawRect(if (broken != null && (r to c) in broken.ice) ERROR_ICE else ICE, Offset(c * cell, r * cell), Size(cell, cell))
            }
        }
        val thin = 1.dp.toPx()
        val thick = 3.dp.toPx()
        val dash = PathEffect.dashPathEffect(floatArrayOf(cell * 0.085f, cell * 0.085f))
        for (r in 0..rows) for (c in 0 until cols) {
            val wall = r == 0 || r == rows || board.isIce(r - 1, c) != board.isIce(r, c)
            drawLine(if (wall) LINE_THICK else LINE_THIN, Offset(c * cell, r * cell), Offset((c + 1) * cell, r * cell),
                strokeWidth = if (wall) thick else thin, cap = if (wall) StrokeCap.Square else StrokeCap.Butt,
                pathEffect = if (wall) null else dash)
        }
        for (r in 0 until rows) for (c in 0..cols) {
            val wall = c == 0 || c == cols || board.isIce(r, c - 1) != board.isIce(r, c)
            drawLine(if (wall) LINE_THICK else LINE_THIN, Offset(c * cell, r * cell), Offset(c * cell, (r + 1) * cell),
                strokeWidth = if (wall) thick else thin, cap = if (wall) StrokeCap.Square else StrokeCap.Butt,
                pathEffect = if (wall) null else dash)
        }

        // Marks under the line.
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
        for ((name, place) in listOf("IN" to board.entry, "OUT" to board.out)) {
            val (r, c) = place.cell(rows, cols)
            drawPlayerLine(LOOP, borderPoint(rows, cols, place, 0f, cell), Offset((c + 0.5f) * cell, (r + 0.5f) * cell),
                strokeWidth = cell * 0.12f, cap = StrokeCap.Round)
            val bad = broken != null && name.lowercase() in broken.arrows
            drawTag(rows, cols, place, name, if (bad) ERROR else INK, cell)
        }
        for (r in 0 until rows) for (c in 0 until cols) {
            if (c < cols - 1) segment(CountryRoadEngine.hKey(r, c), r, c, r, c + 1)
            if (r < rows - 1) segment(CountryRoadEngine.vKey(r, c), r, c, r + 1, c)
        }

        fun arrowInk(key: String) = if (broken != null && key in broken.arrows) ERROR else INK
        board.h.forEachIndexed { r, row ->
            row.forEachIndexed { c, x ->
                if (x != 0) drawArrow(Offset((c + 1) * cell, (r + 0.5f) * cell), if (x == IcebarnEngine.ALONG) 1 else 3,
                    arrowInk(CountryRoadEngine.hKey(r, c)), cell)
            }
        }
        board.v.forEachIndexed { r, row ->
            row.forEachIndexed { c, x ->
                if (x != 0) drawArrow(Offset((c + 0.5f) * cell, (r + 1) * cell), if (x == IcebarnEngine.ALONG) 2 else 0,
                    arrowInk(CountryRoadEngine.vKey(r, c)), cell)
            }
        }
        // A printed arrow shows the way by itself.
        for ((key, d) in directions) {
            if (key in board.arrowKeys) continue
            val (r, c) = key.drop(2).split(",").map { it.toInt() }
            val at = if (key[0] == 'h') Offset((c + 1) * cell, (r + 0.5f) * cell) else Offset((c + 0.5f) * cell, (r + 1) * cell)
            drawHead(at, d, cell * 0.17f, -cell * 0.11f, cell * 0.15f, DIRECTION)
        }

        for ((r, c) in problemCells) {
            val inset = cell * 0.1f
            drawRect(ERROR, Offset(c * cell + inset, r * cell + inset), Size(cell - 2 * inset, cell - 2 * inset),
                style = Stroke(width = 2.dp.toPx()))
        }
    }
}

/** The point [out] cells outside the border at an opening. */
private fun borderPoint(rows: Int, cols: Int, place: Opening, out: Float, cell: Float): Offset {
    val mid = (place.index + 0.5f) * cell
    return when (place.side) {
        Side.TOP -> Offset(mid, -out * cell)
        Side.BOTTOM -> Offset(mid, (rows + out) * cell)
        Side.LEFT -> Offset(-out * cell, mid)
        Side.RIGHT -> Offset((cols + out) * cell, mid)
    }
}

private val AHEAD = listOf(Offset(0f, -1f), Offset(1f, 0f), Offset(0f, 1f), Offset(-1f, 0f))

/** A triangle pointing in direction [d]: its tip and base so far ahead of [at], and half its width. */
private fun DrawScope.drawHead(at: Offset, d: Int, tip: Float, base: Float, half: Float, color: Color) {
    val ahead = AHEAD[d]
    val across = Offset(-ahead.y, ahead.x)
    drawShape(listOf(at + ahead * tip, at + ahead * base + across * half, at + ahead * base - across * half), color)
}

/** A printed arrow, centred on the line between two cells. */
private fun DrawScope.drawArrow(at: Offset, d: Int, color: Color, cell: Float) {
    drawLine(color, at - AHEAD[d] * (cell * 0.3f), at + AHEAD[d] * (cell * 0.1f), strokeWidth = cell * 0.05f)
    drawHead(at, d, cell * 0.33f, cell * 0.06f, cell * 0.14f, color)
}

/** IN or OUT: a tag outside the border, pointing into or out of the board; its text stays upright. */
private fun DrawScope.drawTag(rows: Int, cols: Int, place: Opening, name: String, color: Color, cell: Float) {
    val upDown = place.side == Side.TOP || place.side == Side.BOTTOM
    val half = cell * if (upDown) 0.42f else 0.25f
    val body = if (upDown) 0.47f else 0.75f
    val near = if (name == "IN") 0.25f else 0.06f
    val far = near + body
    val across = if (upDown) Offset(half, 0f) else Offset(0f, half)
    fun at(out: Float) = borderPoint(rows, cols, place, out, cell)
    drawShape(
        if (name == "IN") listOf(at(0.03f), at(near) + across, at(far) + across, at(far) - across, at(near) - across)
        else listOf(at(far + 0.22f), at(far) + across, at(near) + across, at(near) - across, at(far) - across),
        color,
    )
    val paint = android.graphics.Paint().apply {
        this.color = PAPER.toArgb()
        textSize = cell * 0.33f
        textAlign = android.graphics.Paint.Align.CENTER
        isAntiAlias = true
        typeface = android.graphics.Typeface.DEFAULT_BOLD
    }
    val fm = paint.fontMetrics
    val center = at((near + far) / 2)
    drawContext.canvas.nativeCanvas.drawText(name, center.x, center.y - (fm.ascent + fm.descent) / 2, paint)
}

private fun DrawScope.drawShape(points: List<Offset>, color: Color) = drawPath(
    Path().apply {
        moveTo(points[0].x, points[0].y)
        points.drop(1).forEach { lineTo(it.x, it.y) }
        close()
    },
    color,
)
