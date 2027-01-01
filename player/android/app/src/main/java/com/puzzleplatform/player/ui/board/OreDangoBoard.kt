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
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.OreDangoEngine
import com.puzzleplatform.player.puzzle.OreDangoEngine.Point
import kotlin.math.floor
import kotlin.math.hypot
import com.puzzleplatform.player.ui.theme.themed

/** A black circle's fill; BLACK_FILL in OreDangoBoard.tsx (not a room board). */
internal val ORE_DANGO_BLACK: Color get() = themed(Color(0xFF333333))
private val DOT_FILL: Color get() = themed(Color(0xFF888888))
private val ERROR = Color(0xFFDD3333)
private val PROBLEM = Color(0xFFCC3333)
private val EMPTY_POINT: Color get() = themed(Color(0xFFBBBBBB))
private val DRAG_LINE = Color(0xFF4A90D9)

/** Ring radius over the pitch; RING_R in OreDangoBoard.tsx. */
private const val RING = 0.36f

/**
 * Compose Canvas renderer for Ore Dango (puzzle type 58), the analog of
 * frontend/src/components/OreDangoBoard.tsx: each lattice point at a cell centre, circles
 * as rings, lines straight from rim to rim. A black circle is filled #333 with its number
 * in white; a dot is a small grey centre dot. With [liveValidate] a broken number or three
 * alike in a row is outlined red.
 *
 * Play: a tap on a circle goes to [onTapCell] (the shared shade/mark cycle,
 * vm::tapShadeCell); empty points take no input. Two fingers pan / zoom.
 *
 * The Admin review editor passes [onTapCell] to cycle a point (Circles mode) or
 * [onToggleLink] (Lines mode: a drag from one point to another toggles the line), plus
 * [showEmptyPoints] and [problemCells] (row, col), outlined dashed red.
 */
@Composable
fun OreDangoBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    onTapCell: ((col: Int, row: Int) -> Unit)?,
    modifier: Modifier = Modifier,
    liveValidate: Boolean = false,
    onToggleLink: ((a: Point, b: Point) -> Unit)? = null,
    showEmptyPoints: Boolean = false,
    problemCells: Set<Pair<Int, Int>> = emptySet(),
) {
    val board = remember(puzzle.id, puzzle.canonRepr) { OreDangoEngine.parseBoard(puzzle) }
    val rows = board.rows
    val cols = board.cols
    if (rows == 0 || cols == 0 || board.circles.any { it.size != cols }) return
    val states = OreDangoEngine.states(board, userValues)
    val errors = if (liveValidate) OreDangoEngine.errors(board, states) else null

    val onTap = rememberUpdatedState(onTapCell)
    val onToggle = rememberUpdatedState(onToggleLink)
    // The link drag: its start point and the point under the finger now.
    val drag = remember { arrayOfNulls<Point>(2) }
    val dragTick = remember { androidx.compose.runtime.mutableIntStateOf(0) }

    fun pointAt(fx: Float, fy: Float): Point? {
        val c = floor(fx).toInt()
        val r = floor(fy).toInt()
        return if (r in 0 until rows && c in 0 until cols) Point(r, c) else null
    }

    ZoomableBoard(
        cols = cols,
        rows = rows,
        resetKey = puzzle.id,
        modifier = modifier,
        onTapCell = { col, row -> onTap.value?.invoke(col, row) },
        onDrawStartPrecise = if (onToggleLink == null) null else { fx, fy ->
            drag[0] = pointAt(fx, fy)
            drag[1] = null
            dragTick.intValue++
        },
        onDrawToPrecise = if (onToggleLink == null) null else { fx, fy ->
            val p = pointAt(fx, fy)
            if (p != drag[1]) {
                drag[1] = p
                dragTick.intValue++
            }
        },
        onDrawEnd = if (onToggleLink == null) null else {
            {
                val a = drag[0]
                val b = drag[1]
                drag[0] = null
                drag[1] = null
                dragTick.intValue++
                if (a != null && b != null && a != b) onToggle.value?.invoke(a, b)
            }
        },
    ) { cell ->
        dragTick.intValue // redraw while dragging
        drawRect(themed(Color.White), Offset.Zero, Size(cols * cell, rows * cell))
        for (l in board.links) {
            if (!board.onBoard(l[0], l[1]) || !board.onBoard(l[2], l[3])) continue
            drawOreDangoLink(board, l, cell, themed(Color.Black))
        }
        val a = drag[0]
        val b = drag[1]
        if (a != null && b != null && a != b) drawOreDangoLink(board, listOf(a.r, a.c, b.r, b.c), cell, DRAG_LINE)
        for (r in 0 until rows) for (c in 0 until cols) {
            val centre = Offset((c + 0.5f) * cell, (r + 0.5f) * cell)
            if (!board.isCircle(r, c)) {
                if (showEmptyPoints) drawCircle(EMPTY_POINT, cell * 0.05f, centre)
                if (board.clueAt(r, c) >= 0) drawCenteredNumber(board.clueAt(r, c), centre, cell * 0.85f, themed(Color.Black))
                continue
            }
            val bad = errors != null && ((r to c) in errors.cells || (r to c) in errors.clues)
            val badClue = errors != null && (r to c) in errors.clues
            drawOreDangoCircle(board.clueAt(r, c), states[r][c], centre, cell, if (bad) ERROR else themed(Color.Black), badClue)
        }
        val inset = cell * 0.06f
        val dashed = PathEffect.dashPathEffect(floatArrayOf(cell * 0.1f, cell * 0.06f))
        for ((r, c) in problemCells) {
            drawRect(
                PROBLEM,
                Offset(c * cell + inset, r * cell + inset),
                Size(cell - 2 * inset, cell - 2 * inset),
                style = Stroke(width = 2.dp.toPx(), pathEffect = dashed),
            )
        }
    }
}

/** A line between its ends (pitch [cell]): a circle's rim, or the centre of an empty point, where it bends. */
internal fun DrawScope.drawOreDangoLink(
    board: OreDangoEngine.Board,
    link: List<Int>,
    cell: Float,
    color: Color,
    left: Float = 0f,
    top: Float = 0f,
) {
    val ax = left + (link[1] + 0.5f) * cell
    val ay = top + (link[0] + 0.5f) * cell
    val bx = left + (link[3] + 0.5f) * cell
    val by = top + (link[2] + 0.5f) * cell
    val len = hypot(bx - ax, by - ay).takeIf { it > 0f } ?: return
    val ux = (bx - ax) / len * RING * cell
    val uy = (by - ay) / len * RING * cell
    val ra = if (board.isCircle(link[0], link[1])) 1f else 0f
    val rb = if (board.isCircle(link[2], link[3])) 1f else 0f
    drawLine(
        color,
        Offset(ax + ux * ra, ay + uy * ra),
        Offset(bx - ux * rb, by - uy * rb),
        cell * 0.065f,
        cap = StrokeCap.Round,
    )
}

/** One circle: ring, black fill, number and dot as on the web board. */
internal fun DrawScope.drawOreDangoCircle(
    clue: Int,
    state: Int,
    centre: Offset,
    cell: Float,
    ring: Color = themed(Color.Black),
    badClue: Boolean = false,
) {
    val radius = RING * cell
    val black = state == OreDangoEngine.BLACK
    drawCircle(if (black) ORE_DANGO_BLACK else themed(Color.White), radius, centre)
    val width = cell * if (ring == themed(Color.Black)) 0.04f else 0.07f
    drawCircle(ring, radius, centre, style = Stroke(width))
    if (clue >= 0) {
        val ink = when {
            black -> themed(Color.White)
            badClue -> ERROR
            else -> themed(Color.Black)
        }
        drawCenteredNumber(clue, centre, cell * 0.85f, ink)
    }
    if (state == OreDangoEngine.DOT) {
        if (clue < 0) drawCircle(DOT_FILL, cell * 0.09f, centre)
        else drawCircle(DOT_FILL, cell * 0.06f, centre + Offset(radius * 0.62f, radius * 0.62f))
    }
}
