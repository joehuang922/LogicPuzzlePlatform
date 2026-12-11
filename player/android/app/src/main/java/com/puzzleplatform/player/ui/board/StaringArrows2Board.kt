package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.StaringArrows2Engine
import com.puzzleplatform.player.ui.theme.themed

// Colors match the web board (StaringArrows2Board.tsx).
private val PAPER: Color get() = themed(Color.White)
private val INK: Color get() = themed(Color(0xFF222222))
private val NUMBER: Color get() = themed(Color.White)
private val GRID: Color get() = themed(Color(0xFFBBBBBB))
private val MUTED: Color get() = themed(Color(0xFF888888))
private val ERROR = Color(0xFFD32F2F)
private val ERROR_TINT = Color(0xFFFDE0E0)
private val PROBLEM = Color(0xFFDD3333)

/** Rotation in degrees of the up-pointing arrow glyph for each arrow state. */
private val ROTATION = mapOf(
    StaringArrows2Engine.UP to 0f,
    StaringArrows2Engine.RIGHT to 90f,
    StaringArrows2Engine.DOWN to 180f,
    StaringArrows2Engine.LEFT to 270f,
)

/**
 * Compose Canvas renderer for Staring Arrows 2 (puzzle type 60), the analog of
 * frontend/src/components/StaringArrows2Board.tsx.
 *
 * Black cells (white numbers) and white cells, Akari's look; arrows are ink, dots small
 * muted discs. A one-finger drag from a white cell along its row or column places a
 * facing pair at both ends, or (to the next cell) one arrow pointing there; a tap cycles
 * empty -> dot -> empty and clears an arrow. Changes go out through [onSetValues] as one
 * atomic update. With [liveValidate], arrows that can't get a partner and numbers already
 * broken turn red, and dotted cells cut apart by arrows are tinted
 * (StaringArrows2Engine.errors).
 *
 * The Admin review editor passes [onEditCell] (a tap cycles the cell's colour / number)
 * instead of playing, and [problemCells] to frame cells with format problems.
 */
@Composable
fun StaringArrows2Board(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    onSetValues: (Map<String, Int>) -> Unit,
    modifier: Modifier = Modifier,
    liveValidate: Boolean = false,
    onEditCell: ((row: Int, col: Int) -> Unit)? = null,
    problemCells: Set<Pair<Int, Int>> = emptySet(),
) {
    // Keyed on the canon too: the Admin review editor changes it under a stable id.
    val board = remember(puzzle.id, puzzle.canonRepr) { StaringArrows2Engine.parseBoard(puzzle) }
    val rows = board.rows
    val cols = board.cols
    if (rows <= 0 || cols <= 0) return

    val valuesState = rememberUpdatedState(userValues)
    val onSet = rememberUpdatedState(onSetValues)
    val onEdit = rememberUpdatedState(onEditCell)
    val editing = onEditCell != null
    // The drag in progress: start and current end cell, as (row, col).
    val drag = remember { mutableStateOf<Pair<Pair<Int, Int>, Pair<Int, Int>>?>(null) }

    val grid = StaringArrows2Engine.grid(board, userValues)
    val errors = if (liveValidate && !editing) StaringArrows2Engine.errors(board, grid) else null

    ZoomableBoard(
        cols = cols,
        rows = rows,
        resetKey = puzzle.id,
        modifier = modifier,
        onTapCell = { col, row ->
            onEdit.value?.let { edit ->
                edit(row, col)
                return@ZoomableBoard
            }
            if (!board.isWhite(row, col)) return@ZoomableBoard
            val k = StaringArrows2Engine.key(row, col)
            onSet.value(mapOf(k to StaringArrows2Engine.tapValue(valuesState.value[k] ?: 0)))
        },
        onDrawStart = if (editing) null else { cell ->
            drag.value = cell?.let { (c, r) -> (r to c).takeIf { board.isWhite(r, c) } }?.let { it to it }
        },
        onDrawTo = if (editing) null else { cell ->
            val d = drag.value
            if (d != null && cell != null) {
                val (c, r) = cell
                drag.value = d.first to StaringArrows2Engine.dragTarget(d.first, r to c)
            }
        },
        onDrawEnd = if (editing) null else { {
            drag.value?.let { (start, end) ->
                StaringArrows2Engine.dragChanges(board, start, end)?.let { onSet.value(it) }
            }
            drag.value = null
        } },
    ) { cell ->
        val thin = cell * 0.025f
        for (r in 0 until rows) for (c in 0 until cols) {
            val v = board.cells[r][c]
            val topLeft = Offset(c * cell, r * cell)
            val k = StaringArrows2Engine.key(r, c)
            if (v != StaringArrows2Engine.WHITE) {
                drawRect(INK, topLeft, Size(cell, cell))
                if (v in 0..4) drawNumber(v, c, r, cell, if (errors?.clues?.contains(k) == true) ERROR else NUMBER)
                continue
            }
            drawRect(if (errors?.dots?.contains(k) == true) ERROR_TINT else PAPER, topLeft, Size(cell, cell))
            val s = grid[r][c]
            val center = Offset(c * cell + cell / 2, r * cell + cell / 2)
            if (StaringArrows2Engine.isArrow(s)) {
                drawArrow(center, s, cell, if (errors?.arrows?.contains(k) == true) ERROR else INK)
            } else if (s == StaringArrows2Engine.DOT) {
                drawCircle(MUTED, cell * 0.09f, center)
            }
        }
        for (r in 1 until rows) drawLine(GRID, Offset(0f, r * cell), Offset(cols * cell, r * cell), thin)
        for (c in 1 until cols) drawLine(GRID, Offset(c * cell, 0f), Offset(c * cell, rows * cell), thin)
        errors?.clues?.forEach { k ->
            val (r, c) = k.split(",").map { it.toInt() }
            val inset = cell * 0.06f
            drawRect(
                ERROR, Offset(c * cell + inset, r * cell + inset), Size(cell - 2 * inset, cell - 2 * inset),
                style = Stroke(cell * 0.07f),
            )
        }
        for ((r, c) in problemCells) {
            val inset = cell * 0.06f
            drawRect(
                PROBLEM, Offset(c * cell + inset, r * cell + inset), Size(cell - 2 * inset, cell - 2 * inset),
                style = Stroke(cell * 0.07f),
            )
        }
        drawRect(INK, Offset.Zero, Size(cols * cell, rows * cell), style = Stroke(cell * 0.07f))
        drag.value?.let { (start, end) ->
            if (start != end) {
                drawLine(
                    MUTED.copy(alpha = 0.5f),
                    Offset(start.second * cell + cell / 2, start.first * cell + cell / 2),
                    Offset(end.second * cell + cell / 2, end.first * cell + cell / 2),
                    cell * 0.1f,
                    cap = StrokeCap.Round,
                )
            }
        }
    }
}

/** An arrow filling most of the cell, pointing along [dir]. */
private fun DrawScope.drawArrow(center: Offset, dir: Int, cell: Float, color: Color) {
    val h = cell * 0.32f
    val head = cell * 0.16f
    rotate(ROTATION[dir] ?: 0f, pivot = center) {
        drawLine(
            color, Offset(center.x, center.y + h), Offset(center.x, center.y - h + head * 0.6f),
            cell * 0.0625f, cap = StrokeCap.Round,
        )
        val path = Path().apply {
            moveTo(center.x, center.y - h)
            lineTo(center.x - head * 0.75f, center.y - h + head)
            lineTo(center.x + head * 0.75f, center.y - h + head)
            close()
        }
        drawPath(path, color)
    }
}

/** A black cell's 0..4 number, centered in cell (col, row). */
private fun DrawScope.drawNumber(value: Int, col: Int, row: Int, cell: Float, color: Color) {
    val paint = android.graphics.Paint().apply {
        this.color = color.toArgb()
        this.textSize = cell * 0.55f
        this.textAlign = android.graphics.Paint.Align.CENTER
        this.isAntiAlias = true
        this.typeface = android.graphics.Typeface.create(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD)
    }
    val cx = col * cell + cell / 2
    val fm = paint.fontMetrics
    val cy = row * cell + cell / 2 - (fm.ascent + fm.descent) / 2
    drawContext.canvas.nativeCanvas.drawText(value.toString(), cx, cy, paint)
}
