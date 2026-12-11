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
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.DotPlateEngine
import com.puzzleplatform.player.ui.theme.themed
import kotlin.math.hypot
import kotlin.math.roundToInt

private val PAPER: Color get() = themed(Color.White)
private val INK: Color get() = themed(Color(0xFF222222))
private val GRID: Color get() = themed(Color(0xFFBBBBBB))
private val PLAYER: Color get() = themed(Color(0xFF888888))
private val CROSS_INK: Color get() = themed(Color(0xFFAAAAAA))
private val ERROR = Color(0xFFD32F2F)
private val ERROR_TINT = Color(0xFFFDE0E0)
private val PROBLEM = Color(0xFFDD3333)

/** Margin around the grid, in cells, so border dots show whole and are easy to tap. */
private const val PAD_CELLS = 0.4f

/** A tap within this many cells of a grid point picks the point (editor dot mode). */
private const val POINT_REACH = 0.3f

/**
 * Compose Canvas renderer for Dot Plate (puzzle type 59), the analog of
 * frontend/src/components/DotPlateBoard.tsx.
 *
 * A tap snaps to the nearest interior edge ([wallKeyAt], as Double Choco) and cycles it
 * empty -> line -> cross -> empty, like Slitherlink; given lines take no input. Given
 * lines are thick ink, the player's lines thick grey (the theme's muted role), crosses
 * small light X marks, undrawn edges dashed; dots are ink discs drawn on top. With
 * [liveValidate], dots that can't end with 3 lines are ringed red, blocks that can't
 * become valid are tinted and dead-end lines turn red (DotPlateEngine.errors).
 *
 * The Admin review editor passes [onEditEdge] (a tap toggles a given line) or
 * [onEditPoint] (a tap toggles a dot on the nearest grid point) instead of playing, and
 * [problemPoints] to ring grid points with format problems.
 */
@Composable
fun DotPlateBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    onCycleEdge: (key: String, next: Int) -> Unit,
    modifier: Modifier = Modifier,
    liveValidate: Boolean = false,
    onEditEdge: ((key: String) -> Unit)? = null,
    onEditPoint: ((row: Int, col: Int) -> Unit)? = null,
    problemPoints: Set<Pair<Int, Int>> = emptySet(),
) {
    // Keyed on the canon too: the Admin review editor changes it under a stable id.
    val board = remember(puzzle.id, puzzle.canonRepr) { DotPlateEngine.parseBoard(puzzle) }
    val rows = board.rows
    val cols = board.cols
    if (rows <= 0 || cols <= 0) return

    val valuesState = rememberUpdatedState(userValues)
    val onCycle = rememberUpdatedState(onCycleEdge)
    val onEdge = rememberUpdatedState(onEditEdge)
    val onPoint = rememberUpdatedState(onEditPoint)

    val edges = DotPlateEngine.edges(board, userValues)
    val errors = if (liveValidate && onEditEdge == null && onEditPoint == null) DotPlateEngine.errors(board, edges) else null

    ZoomableBoard(
        cols = cols,
        rows = rows,
        resetKey = puzzle.id,
        padCells = PAD_CELLS,
        modifier = modifier,
        onTapCell = { _, _ -> },
        onTapPrecise = { fx, fy ->
            onPoint.value?.let { edit ->
                val pr = fy.roundToInt()
                val pc = fx.roundToInt()
                if (pr in 0..rows && pc in 0..cols && hypot(fx - pc, fy - pr) <= POINT_REACH) edit(pr, pc)
                return@ZoomableBoard
            }
            val key = wallKeyAt(fx, fy, rows, cols) ?: return@ZoomableBoard
            onEdge.value?.let { edit ->
                edit(key)
                return@ZoomableBoard
            }
            val kind = key[0]
            val (r, c) = key.substring(2).split(",").map { it.toInt() }
            if (board.given(kind, r, c)) return@ZoomableBoard
            onCycle.value(key, ((valuesState.value[key] ?: 0) + 1) % 3)
        },
    ) { cell ->
        val pad = PAD_CELLS * cell
        drawRect(PAPER, Offset(-pad, -pad), Size(cols * cell + 2 * pad, rows * cell + 2 * pad))
        errors?.cells?.forEach { key ->
            val (r, c) = key.split(",").map { it.toInt() }
            drawRect(ERROR_TINT, Offset(c * cell, r * cell), Size(cell, cell))
        }

        val thin = cell * 0.025f
        val thick = cell * 0.09f
        val dash = PathEffect.dashPathEffect(floatArrayOf(cell * 0.075f, cell * 0.075f))
        val arm = cell * 0.09f

        fun edge(kind: Char, r: Int, c: Int) {
            val (a, b) = if (kind == 'h') {
                Offset(c * cell, (r + 1) * cell) to Offset((c + 1) * cell, (r + 1) * cell)
            } else {
                Offset((c + 1) * cell, r * cell) to Offset((c + 1) * cell, (r + 1) * cell)
            }
            when (edges.at(kind, r, c)) {
                DotPlateEngine.LINE -> {
                    val key = "$kind:$r,$c"
                    val color = when {
                        errors?.lines?.contains(key) == true -> ERROR
                        board.given(kind, r, c) -> INK
                        else -> PLAYER
                    }
                    drawLine(color, a, b, thick, cap = StrokeCap.Round)
                }
                else -> {
                    drawLine(GRID, a, b, thin, pathEffect = dash)
                    if (edges.at(kind, r, c) == DotPlateEngine.CROSS) {
                        drawCross((a.x + b.x) / 2, (a.y + b.y) / 2, arm, cell * 0.035f)
                    }
                }
            }
        }
        for (r in 0 until rows - 1) for (c in 0 until cols) edge('h', r, c)
        for (r in 0 until rows) for (c in 0 until cols - 1) edge('v', r, c)
        drawRect(INK, Offset.Zero, Size(cols * cell, rows * cell), style = Stroke(thick))

        val dotR = cell * 0.14f
        for (r in 0..rows) for (c in 0..cols) {
            val center = Offset(c * cell, r * cell)
            if (r to c in problemPoints) {
                drawCircle(PROBLEM, dotR + cell * 0.1f, center, style = Stroke(cell * 0.05f))
            }
            if (!board.isDot(r, c)) continue
            drawCircle(INK, dotR, center)
            if (errors?.dots?.contains("$r,$c") == true) {
                drawCircle(ERROR, dotR + cell * 0.03f, center, style = Stroke(cell * 0.06f))
            }
        }
    }
}

private fun DrawScope.drawCross(cx: Float, cy: Float, arm: Float, width: Float) {
    drawLine(CROSS_INK, Offset(cx - arm, cy - arm), Offset(cx + arm, cy + arm), width, cap = StrokeCap.Round)
    drawLine(CROSS_INK, Offset(cx + arm, cy - arm), Offset(cx - arm, cy + arm), width, cap = StrokeCap.Round)
}
