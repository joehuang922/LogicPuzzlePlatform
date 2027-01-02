package com.puzzleplatform.player.ui.board

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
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
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.KinkonkanEngine
import com.puzzleplatform.player.puzzle.KinkonkanEngine.ClueLight
import com.puzzleplatform.player.puzzle.KinkonkanEngine.Side
import com.puzzleplatform.player.puzzle.KinkonkanEngine.Slot
import com.puzzleplatform.player.ui.theme.themed
import kotlin.math.floor

private val PAPER: Color get() = themed(Color.White)
private val INK: Color get() = themed(Color(0xFF222222))
private val LINE_THIN: Color get() = themed(Color(0xFF555555))
private val LINE_THICK: Color get() = themed(Color.Black)
private val MARK: Color get() = themed(Color(0xFF888888))
private val ERROR = Color(0xFFD32F2F)

/** Room around the grid, in cells, for the clues and, past them, the light's counts. */
private const val PAD_CELLS = 1.25f
/** How far from the border a clue and a count are centred, in cells. */
private const val CLUE_AT = 0.52f
private const val COUNT_AT = 1.04f

/** One color per letter, none of them red: red is for errors. Same order on the web. */
private val LIGHT_COLORS = listOf(
    Color(0xFF1E88E5), Color(0xFFF57C00), Color(0xFF2E9D4F), Color(0xFF8E44AD), Color(0xFF00A3A3),
    Color(0xFFD81B9A), Color(0xFF8D6E33), Color(0xFF5C6BC0), Color(0xFF9BB000), Color(0xFF00897B),
)

private fun lightColor(letter: Char): Color = LIGHT_COLORS[(letter - 'A') % LIGHT_COLORS.size]

/** The clue slot at fractional cell coordinates outside the grid, or null inside it or at a corner. */
internal fun kinkonkanSlotAt(x: Float, y: Float, rows: Int, cols: Int): Slot? {
    val c = floor(x).toInt()
    val r = floor(y).toInt()
    return when {
        c in 0 until cols -> if (r < 0) Slot(Side.TOP, c) else if (r >= rows) Slot(Side.BOTTOM, c) else null
        r in 0 until rows -> Slot(if (c < 0) Side.LEFT else Side.RIGHT, r)
        else -> null
    }
}

/**
 * Compose Canvas renderer for Kinkonkan (puzzle type 78), the analog of
 * frontend/src/components/KinkonkanBoard.tsx.
 *
 * A tap cycles a cell none -> / -> \ -> • -> none ([onSetCell] with the "c:r,c" key). [showLight]
 * draws every clue's light through the mirrors so far, with its reflection count where it comes
 * out; a tap on a clue follows that letter's light alone. With [liveValidate] on, what the
 * decided cells already break is red.
 *
 * The Admin review editor passes [onEditTap] (fractional cell coordinates, the margin
 * included); [selectedSlot] is the clue being typed, and problems are framed.
 */
@Composable
fun KinkonkanBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    onSetCell: (key: String, state: Int) -> Unit,
    modifier: Modifier = Modifier,
    showLight: Boolean = false,
    liveValidate: Boolean = false,
    onEditTap: ((x: Float, y: Float) -> Unit)? = null,
    selectedSlot: Slot? = null,
    problemCells: Set<Pair<Int, Int>> = emptySet(),
    problemSlots: Set<Slot> = emptySet(),
) {
    val board = remember(puzzle.id, puzzle.canonRepr) { KinkonkanEngine.parseBoard(puzzle) }
    val rows = board.rows
    val cols = board.cols
    if (rows == 0 || cols == 0) return

    var picked by remember(puzzle.id) { mutableStateOf<Char?>(null) }
    val valuesState = rememberUpdatedState(userValues)
    val onSet = rememberUpdatedState(onSetCell)
    val onEdit = rememberUpdatedState(onEditTap)
    val boardState = rememberUpdatedState(board)
    val cells = remember(board, userValues) { KinkonkanEngine.cells(rows, cols, userValues) }
    val lights = remember(board, cells, showLight, picked) {
        if (showLight || picked != null) KinkonkanEngine.clueLights(board, cells, picked) else emptyList()
    }
    val broken = remember(board, cells, liveValidate) {
        if (liveValidate) KinkonkanEngine.brokenClues(board, cells) else null
    }

    Column(modifier) {
        ZoomableBoard(
            cols = cols,
            rows = rows,
            resetKey = puzzle.id,
            padCells = PAD_CELLS,
            onTapCell = { _, _ -> },
            // Taps come with fractions so that one in the margin is a clue, not the cell by it.
            onTapPrecise = { x, y ->
                val edit = onEdit.value
                val slot = kinkonkanSlotAt(x, y, rows, cols)
                val r = floor(y).toInt()
                val c = floor(x).toInt()
                if (edit != null) edit(x, y)
                else if (slot != null) {
                    KinkonkanEngine.parseClue(boardState.value.side(slot.side)[slot.index])?.let { (letter, _) ->
                        picked = if (picked == letter) null else letter
                    }
                } else if (r in 0 until rows && c in 0 until cols) {
                    val key = KinkonkanEngine.cellKey(r, c)
                    onSet.value(key, ((valuesState.value[key] ?: 0) + 1) % 4)
                }
            },
        ) { cell ->
            val pad = PAD_CELLS * cell
            drawRect(PAPER, Offset(-pad, -pad), Size(cols * cell + 2 * pad, rows * cell + 2 * pad))
            val thin = 1.dp.toPx()
            val thick = 3.dp.toPx()
            val dash = PathEffect.dashPathEffect(floatArrayOf(cell * 0.085f, cell * 0.085f))
            val walls = board.walls
            fun gridLine(wall: Boolean, from: Offset, to: Offset) = drawLine(
                if (wall) LINE_THICK else LINE_THIN, from, to, strokeWidth = if (wall) thick else thin,
                cap = if (wall) StrokeCap.Square else StrokeCap.Butt, pathEffect = if (wall) null else dash,
            )
            for (r in 0..rows) for (c in 0 until cols) {
                gridLine(r == 0 || r == rows || walls.wallBelow(r - 1, c), Offset(c * cell, r * cell), Offset((c + 1) * cell, r * cell))
            }
            for (r in 0 until rows) for (c in 0..cols) {
                gridLine(c == 0 || c == cols || walls.wallRight(r, c - 1), Offset(c * cell, r * cell), Offset(c * cell, (r + 1) * cell))
            }

            for (side in Side.entries) board.side(side).forEachIndexed { i, text ->
                if (text == "") return@forEachIndexed
                val slot = Slot(side, i)
                val letter = KinkonkanEngine.parseClue(text)?.first
                val wrong = broken != null && slot in broken.clues
                val ink = if (wrong) ERROR else if (letter != null && lights.any { it.letter == letter }) lightColor(letter) else INK
                drawLabel(text, slotPoint(rows, cols, slot, CLUE_AT, cell), cell * 0.47f, ink, bold = wrong)
            }

            for (light in lights) drawLight(light, rows, cols, cell)

            val inset = cell * 0.11f
            for (r in 0 until rows) for (c in 0 until cols) {
                val bad = broken != null && (r to c) in broken.cells
                val (x1, y1) = c * cell + inset to r * cell + inset
                val (x2, y2) = (c + 1) * cell - inset to (r + 1) * cell - inset
                when (cells[r][c]) {
                    KinkonkanEngine.SLASH ->
                        drawLine(if (bad) ERROR else INK, Offset(x1, y2), Offset(x2, y1), strokeWidth = cell * 0.11f, cap = StrokeCap.Round)
                    KinkonkanEngine.BACKSLASH ->
                        drawLine(if (bad) ERROR else INK, Offset(x1, y1), Offset(x2, y2), strokeWidth = cell * 0.11f, cap = StrokeCap.Round)
                    KinkonkanEngine.DOT ->
                        drawCircle(if (bad) ERROR else MARK, cell * 0.09f, Offset((x1 + x2) / 2, (y1 + y2) / 2))
                }
            }

            fun frame(center: Offset, color: Color) {
                val half = cell * 0.42f
                drawRect(color, center - Offset(half, half), Size(2 * half, 2 * half), style = Stroke(width = 2.dp.toPx()))
            }
            for ((r, c) in problemCells) frame(Offset((c + 0.5f) * cell, (r + 0.5f) * cell), ERROR)
            for (slot in problemSlots) frame(slotPoint(rows, cols, slot, CLUE_AT, cell), ERROR)
            selectedSlot?.let { frame(slotPoint(rows, cols, it, CLUE_AT, cell), LIGHT_COLORS[0]) }
        }
        if (onEditTap == null) {
            Text(
                picked?.let { "Showing $it only; tap it again to go back" } ?: "Tap a clue to follow its light alone",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

/** The point [out] cells outside the border at a slot. */
private fun slotPoint(rows: Int, cols: Int, slot: Slot, out: Float, cell: Float): Offset {
    val mid = (slot.index + 0.5f) * cell
    return when (slot.side) {
        Side.TOP -> Offset(mid, -out * cell)
        Side.BOTTOM -> Offset(mid, (rows + out) * cell)
        Side.LEFT -> Offset(-out * cell, mid)
        Side.RIGHT -> Offset((cols + out) * cell, mid)
    }
}

/** One clue's light: its way through the grid, an arrowhead where it isn't joined, its count. */
private fun DrawScope.drawLight(light: ClueLight, rows: Int, cols: Int, cell: Float) {
    val color = lightColor(light.letter)
    val end = slotPoint(rows, cols, light.exit, 0f, cell)
    val path = Path().apply {
        slotPoint(rows, cols, light.from, 0f, cell).let { moveTo(it.x, it.y) }
        for ((r, c) in light.cells) lineTo((c + 0.5f) * cell, (r + 0.5f) * cell)
        lineTo(end.x, end.y)
    }
    val dash = if (light.second) PathEffect.dashPathEffect(floatArrayOf(cell / 6, cell / 6)) else null
    drawPath(path, color, alpha = 0.65f, style = Stroke(width = cell * 0.085f, join = StrokeJoin.Round, pathEffect = dash))
    if (!light.joined) {
        val tip = slotPoint(rows, cols, light.exit, 0.22f, cell)
        val half = cell * 0.14f
        val side = if (light.exit.side == Side.TOP || light.exit.side == Side.BOTTOM) Offset(half, 0f) else Offset(0f, half)
        drawPath(
            Path().apply {
                moveTo(tip.x, tip.y)
                (end - side).let { lineTo(it.x, it.y) }
                (end + side).let { lineTo(it.x, it.y) }
                close()
            },
            color,
        )
    }
    val ends = if (light.joined) listOf(light.exit, light.from) else listOf(light.exit)
    for (slot in ends) drawLabel(light.count.toString(), slotPoint(rows, cols, slot, COUNT_AT, cell), cell * 0.3f, color)
}

private fun DrawScope.drawLabel(text: String, center: Offset, size: Float, color: Color, bold: Boolean = false) {
    val paint = android.graphics.Paint().apply {
        this.color = color.toArgb()
        textSize = size
        textAlign = android.graphics.Paint.Align.CENTER
        isAntiAlias = true
        if (bold) typeface = android.graphics.Typeface.DEFAULT_BOLD
    }
    val fm = paint.fontMetrics
    drawContext.canvas.nativeCanvas.drawText(text, center.x, center.y - (fm.ascent + fm.descent) / 2, paint)
}
