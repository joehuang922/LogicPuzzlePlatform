package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.ChainSudokuAuthoring
import com.puzzleplatform.player.puzzle.ChainSudokuEngine
import com.puzzleplatform.player.puzzle.ChainSudokuEngine.Dir
import com.puzzleplatform.player.puzzle.ChainSudokuEngine.Links
import com.puzzleplatform.player.puzzle.ChainSudokuEngine.Slot
import com.puzzleplatform.player.ui.theme.themed

private val PLATE: Color get() = themed(Color(0xFFF5F2F6))
private val CELL_BG: Color get() = themed(Color.White)
private val INK: Color get() = themed(Color(0xFF3A2430))
private val HINT_COLOR: Color get() = themed(Color.Black)
private val USER_COLOR: Color get() = themed(Color(0xFF888888))
private val NOTE_COLOR: Color get() = themed(Color(0xFF999999))
private val CONFLICT_COLOR = Color(0xFFD32F2F)
private val SELECT_FILL: Color get() = themed(Color(0xFFBBDEFB))
private val PEER_FILL: Color get() = themed(Color(0xFFE8F2FC))
private val HINT_FOCUS_FILL: Color get() = themed(Color(0xFFFFF59D))

/** Link fills, as web's LINK_FILLS: grey and white bars are outlined in [INK]. */
internal val LINK_FILLS get() = mapOf(2 to themed(Color(0xFF9E9E9E)), 3 to themed(Color.White))

/**
 * Compose Canvas renderer for chain sudoku (type 53), the analog of
 * frontend/src/components/ChainSudokuBoard.tsx: the print layout of unequal sudoku
 * (separate outlined squares on one light plate, no boxes) with the links in the gaps.
 * Black links are solid bars; grey and white ones outlined bars, drawn after the black
 * ones so they cross over them as in print. Any N x N board, 4 to 9.
 *
 * Play: tapping a non-given cell selects it (the caller shows a [DigitBar]); the
 * selected cell's row, column and chain are tinted. With [liveValidate], digits that
 * repeat in a row, column or chain are red.
 *
 * Review (admin): [onTapLink] makes the gaps tappable (a side gap is its link; a corner
 * gap the diagonal nearer the tap, see [ChainSudokuAuthoring.slotAt]); [links] overrides
 * the canon's, and [markCells] are outlined red (format problems), with [chainSizes]
 * written small in the cells of a chain of the wrong size.
 */
@Composable
fun ChainSudokuBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    liveValidate: Boolean,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    modifier: Modifier = Modifier,
    hintCell: String? = null,
    onTapLink: ((Slot) -> Unit)? = null,
    markCells: Set<String> = emptySet(),
    chainSizes: Array<IntArray>? = null,
) {
    val n = remember(puzzle.id, puzzle.canonRepr) { ChainSudokuEngine.size(puzzle) }
    val hints = remember(puzzle.id, puzzle.canonRepr) { ChainSudokuEngine.parseHints(puzzle) }
    val links = remember(puzzle.id, puzzle.canonRepr) { ChainSudokuEngine.parseLinks(puzzle) }
    val chainOf = remember(links, n) {
        val ids = Array(n) { IntArray(n) { -1 } }
        ChainSudokuEngine.chains(links, n).forEachIndexed { k, chain ->
            for (id in chain.cells) if (ids[id / n][id % n] < 0) ids[id / n][id % n] = k
        }
        ids
    }
    val conflicts = if (liveValidate) ChainSudokuEngine.findConflicts(puzzle, userValues) else emptySet()

    fun tapCell(col: Int, row: Int) {
        if (hints[row][col] > 0) return // givens are locked
        val key = "$col,$row"
        onSelectCell(if (selectedCell == key) null else key)
    }

    val relay = LocalRelayCells.current
    ZoomableBoard(
        cols = n,
        rows = n,
        resetKey = puzzle.id,
        modifier = modifier,
        onTapCell = { col, row -> if (onTapLink == null) tapCell(col, row) },
        onTapPrecise = if (onTapLink == null) null else { fc, fr ->
            val slot = ChainSudokuAuthoring.slotAt(fc, fr, n)
            if (slot != null) onTapLink(slot) else tapCell(fc.toInt().coerceIn(0, n - 1), fr.toInt().coerceIn(0, n - 1))
        },
    ) { slot ->
        val board = n * slot
        val inset = slot * SLOT_INSET
        val square = slot - 2 * inset
        drawRect(themed(Color.White), size = Size(board, board))
        drawRect(PLATE, size = Size(board, board))

        drawChainLinks(links, n, slot)

        val selected = selectedCell?.split(",")?.mapNotNull { it.toIntOrNull() }?.takeIf { it.size == 2 }
        val outline = 1.2.dp.toPx()
        for (row in 0 until n) {
            for (col in 0 until n) {
                val key = "$col,$row"
                val peer = selected != null && (
                    selected[0] == col || selected[1] == row ||
                        (chainOf[row][col] >= 0 && chainOf[row][col] == chainOf[selected[1]][selected[0]])
                    )
                val fill = when {
                    selected != null && selected[0] == col && selected[1] == row -> SELECT_FILL
                    hintCell == key -> HINT_FOCUS_FILL
                    peer -> PEER_FILL
                    else -> CELL_BG
                }
                val topLeft = Offset(col * slot + inset, row * slot + inset)
                drawRect(fill, topLeft = topLeft, size = Size(square, square))
                val marked = key in markCells
                drawRect(
                    if (marked) CONFLICT_COLOR else INK,
                    topLeft = topLeft,
                    size = Size(square, square),
                    style = Stroke(if (marked) outline * 2 else outline),
                )
                val size = chainSizes?.getOrNull(row)?.getOrNull(col) ?: 0
                if (size != 0 && size != n) {
                    chainText(size, col * slot + inset + square * 0.85f, row * slot + inset + square * 0.85f, square * 0.22f, CONFLICT_COLOR, bold = false)
                }
            }
        }

        drawRelayUnder(relay, { col -> col * slot + inset }, { row -> row * slot + inset }, square)
        val textSize = square * 0.58f
        for (row in 0 until n) {
            for (col in 0 until n) {
                val key = "$col,$row"
                val cx = col * slot + slot / 2
                val cy = row * slot + slot / 2
                val hint = hints[row][col]
                if (hint > 0) {
                    chainText(hint, cx, cy, textSize, if (key in conflicts) CONFLICT_COLOR else HINT_COLOR, bold = true)
                    continue
                }
                val entered = userValues[key] ?: 0
                if (entered > 0) {
                    chainText(entered, cx, cy, textSize, if (key in conflicts) CONFLICT_COLOR else USER_COLOR, bold = false)
                    continue
                }
                val third = square / 3f
                for (digit in 1..n) {
                    if (userValues["n:$key:$digit"] != 1) continue
                    val sub = digit - 1
                    chainText(
                        digit,
                        col * slot + inset + (sub % 3 + 0.5f) * third,
                        row * slot + inset + (sub / 3 + 0.5f) * third,
                        third * 0.8f,
                        NOTE_COLOR,
                        bold = false,
                    )
                }
            }
        }
        drawRelayOver(relay, { col -> col * slot + inset }, { row -> row * slot + inset }, square)
    }
}

/** The ends of a link on slots of [slot] px: from one square's edge or corner to the other's. */
internal fun linkEnds(s: Slot, slot: Float): Pair<Offset, Offset> {
    val inset = slot * SLOT_INSET
    val far = slot - inset // a square's far edge within its slot
    val (dir, r, c) = s
    return when (dir) {
        Dir.H -> Offset(c * slot + far, r * slot + slot / 2) to Offset((c + 1) * slot + inset, r * slot + slot / 2)
        Dir.V -> Offset(c * slot + slot / 2, r * slot + far) to Offset(c * slot + slot / 2, (r + 1) * slot + inset)
        Dir.DR -> Offset(c * slot + far, r * slot + far) to Offset((c + 1) * slot + inset, (r + 1) * slot + inset)
        Dir.DL -> Offset((c + 1) * slot + inset, r * slot + far) to Offset(c * slot + far, (r + 1) * slot + inset)
    }
}

/**
 * Every link, black first, then grey, then white. Widths follow web (a 40-unit square:
 * black 3.2, outlined 6.4 with a 1.3 outline). Each bar runs a little into its squares;
 * draw the squares after it.
 */
internal fun DrawScope.drawChainLinks(links: Links, n: Int, slot: Float) {
    val square = slot * (1 - 2 * SLOT_INSET)
    val black = square * 0.08f
    val outlined = square * 0.16f
    val edge = square * 0.0325f
    val overlap = square * 0.04f
    val present = links.slots(n)
    for (style in 1..3) {
        for (s in present) {
            if (links.at(s) != style) continue
            val (a, b) = linkEnds(s, slot)
            val d = b - a
            val len = d.getDistance().coerceAtLeast(1f)
            val u = Offset(d.x / len * overlap, d.y / len * overlap)
            val (p, q) = a - u to b + u
            if (style == 1) {
                drawLine(INK, p, q, black, cap = StrokeCap.Butt)
            } else {
                drawLine(INK, p, q, outlined, cap = StrokeCap.Butt)
                drawLine(LINK_FILLS.getValue(style), p, q, outlined - 2 * edge, cap = StrokeCap.Butt)
            }
        }
    }
}

private fun DrawScope.chainText(value: Int, cx: Float, cy: Float, textSize: Float, color: Color, bold: Boolean) {
    val paint = android.graphics.Paint().apply {
        this.color = color.toArgb()
        this.textSize = textSize
        this.textAlign = android.graphics.Paint.Align.CENTER
        this.isAntiAlias = true
        this.typeface = if (bold) {
            android.graphics.Typeface.create(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD)
        } else {
            android.graphics.Typeface.DEFAULT
        }
    }
    val fm = paint.fontMetrics
    drawContext.canvas.nativeCanvas.drawText(value.toString(), cx, cy - (fm.ascent + fm.descent) / 2, paint)
}
