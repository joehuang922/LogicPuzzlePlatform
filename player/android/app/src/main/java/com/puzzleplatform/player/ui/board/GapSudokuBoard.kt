package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.SudokuEngine
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import com.puzzleplatform.player.ui.theme.themed

/** Gap between neighbouring squares, as a fraction of a square (as on web: 16 / 40). */
internal const val GAP_RATIO = 0.4f

/** Half the gap, as a fraction of a slot (one square plus a gap). */
internal const val SLOT_INSET = GAP_RATIO / 2f / (1f + GAP_RATIO)

private val PAGE_BG: Color get() = themed(Color.White)
private val BOX_TINTS get() = listOf(themed(Color(0xFFC9B8CF)), themed(Color(0xFFF5F2F6)))
private val CELL_BG: Color get() = themed(Color.White)
private val OUTLINE: Color get() = themed(Color(0xFF3A2430))
private val HINT_COLOR: Color get() = themed(Color.Black)
private val USER_COLOR: Color get() = themed(Color(0xFF888888))
private val NOTE_COLOR: Color get() = themed(Color(0xFF999999))
internal val GAP_CONFLICT_COLOR = Color(0xFFD32F2F)
private val SELECT_FILL: Color get() = themed(Color(0xFFBBDEFB))
private val PEER_FILL: Color get() = themed(Color(0xFFE8F2FC))
private val HINT_FOCUS_FILL: Color get() = themed(Color(0xFFFFF59D))

/**
 * The Compose Canvas board shared by sudoku variants whose clues sit in the gaps between
 * neighbouring cells (unequal sudoku's signs, joint sudoku's joints), the analog of
 * frontend/src/components/GapSudokuBoard.tsx, laid out like the print: each cell a
 * separate outlined square, the clues in the gaps, and each box on a tinted backing
 * plate (checkerboard of two tints); a boxless board sits on one light plate. Any N x N
 * board, 4 to 9. The variant draws its clue in each gap with [drawGap] and supplies its
 * rule check ([conflicts], [brokenGaps]).
 *
 * On [ZoomableBoard]'s N x N grid each slot is one square plus half a gap on every side,
 * so the signs sit on the slot boundaries and a tap anywhere in a slot is that cell.
 *
 * Play: tapping a non-given cell selects it (the caller shows a [DigitBar]). With
 * live validation on, [conflicts] cells are red and [drawGap] gets `broken` for each of
 * [brokenGaps].
 *
 * Review (admin): [onTapGap] makes the gaps tappable — a tap near a slot boundary is
 * that gap's, the rest of the slot selects the cell. The review hands in a puzzle with
 * all-zero hints and the givens in [userValues], so every cell stays editable.
 */
@Composable
fun GapSudokuBoard(
    puzzle: Puzzle,
    dims: SudokuEngine.Dims,
    hints: Array<IntArray>,
    userValues: Map<String, Int>,
    conflicts: Set<String>,
    brokenGaps: Set<Gap>,
    drawGap: DrawScope.(gap: Gap, cx: Float, cy: Float, gapPx: Float, broken: Boolean) -> Unit,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    modifier: Modifier = Modifier,
    hintCell: String? = null,
    onTapGap: ((Gap) -> Unit)? = null,
) {
    val n = dims.size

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
        onTapCell = { col, row -> if (onTapGap == null) tapCell(col, row) },
        onTapPrecise = if (onTapGap == null) null else { fc, fr ->
            val gap = gapAt(fc, fr, n)
            if (gap != null) onTapGap(gap) else tapCell(fc.toInt().coerceIn(0, n - 1), fr.toInt().coerceIn(0, n - 1))
        },
    ) { slot ->
        val board = n * slot
        val inset = slot * SLOT_INSET
        val square = slot - 2 * inset
        drawRect(PAGE_BG, size = Size(board, board))
        drawBoxPlates(dims, slot, BOX_TINTS)

        val selected = selectedCell?.split(",")?.mapNotNull { it.toIntOrNull() }?.takeIf { it.size == 2 }
        val outline = 1.2.dp.toPx()
        for (row in 0 until n) {
            for (col in 0 until n) {
                val key = "$col,$row"
                val fill = when {
                    selected != null && selected[0] == col && selected[1] == row -> SELECT_FILL
                    hintCell == key -> HINT_FOCUS_FILL
                    selected != null && isPeer(col, row, selected[0], selected[1], dims) -> PEER_FILL
                    else -> CELL_BG
                }
                val topLeft = Offset(col * slot + inset, row * slot + inset)
                drawRect(fill, topLeft = topLeft, size = Size(square, square))
                drawRect(OUTLINE, topLeft = topLeft, size = Size(square, square), style = Stroke(outline))
            }
        }

        // Gap clues on the slot boundaries.
        val gapPx = 2 * inset
        for (r in 0 until n) for (c in 0 until n - 1) {
            val gap = Gap(true, r, c)
            drawGap(gap, (c + 1) * slot, r * slot + slot / 2, gapPx, gap in brokenGaps)
        }
        for (r in 0 until n - 1) for (c in 0 until n) {
            val gap = Gap(false, r, c)
            drawGap(gap, c * slot + slot / 2, (r + 1) * slot, gapPx, gap in brokenGaps)
        }

        // Digits and pencil marks.
        drawRelayUnder(relay, { col -> col * slot + inset }, { row -> row * slot + inset }, square)
        val textSize = square * 0.58f
        for (row in 0 until n) {
            for (col in 0 until n) {
                val key = "$col,$row"
                val cx = col * slot + slot / 2
                val cy = row * slot + slot / 2
                val hint = hints[row][col]
                if (hint > 0) {
                    drawDigit(hint, cx, cy, textSize, if (key in conflicts) GAP_CONFLICT_COLOR else HINT_COLOR, bold = true)
                    continue
                }
                val entered = userValues[key] ?: 0
                if (entered > 0) {
                    drawDigit(entered, cx, cy, textSize, if (key in conflicts) GAP_CONFLICT_COLOR else USER_COLOR, bold = false)
                    continue
                }
                val third = square / 3f
                for (digit in 1..n) {
                    if (userValues["n:$key:$digit"] != 1) continue
                    val sub = digit - 1
                    drawDigit(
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

/**
 * The backing plates: each box a rectangle of slots, neighbouring boxes in alternating
 * [tints]; a boxless board is one plate in the light tint.
 */
internal fun DrawScope.drawBoxPlates(dims: SudokuEngine.Dims, slot: Float, tints: List<Color>) {
    val n = dims.size
    if (!dims.boxes) {
        drawRect(tints[1], size = Size(n * slot, n * slot))
        return
    }
    val (w, h) = dims.roomWidth to dims.roomHeight
    for (br in 0 until n / h) for (bc in 0 until n / w) {
        drawRect(
            tints[(br + bc) % 2],
            topLeft = Offset(bc * w * slot, br * h * slot),
            size = Size(w * slot, h * slot),
        )
    }
}

/**
 * The gap a fractional tap (in slot units) on an N x N board lands on, or null for a
 * cell tap. A tap within [GAP_TAP_ZONE] of an interior slot boundary is that gap's; near
 * a corner the closer boundary wins.
 */
internal fun gapAt(fc: Float, fr: Float, n: Int = UnequalSudokuEngine.SIZE): Gap? {
    val col = fc.toInt().coerceIn(0, n - 1)
    val row = fr.toInt().coerceIn(0, n - 1)
    val fx = fc - col
    val fy = fr - row
    // Distance to the nearest interior vertical / horizontal boundary, and that gap.
    val vertical: Pair<Float, Gap>? = when {
        fx < 0.5f && col > 0 -> fx to Gap(true, row, col - 1)
        fx >= 0.5f && col < n - 1 -> (1f - fx) to Gap(true, row, col)
        else -> null
    }
    val horizontal: Pair<Float, Gap>? = when {
        fy < 0.5f && row > 0 -> fy to Gap(false, row - 1, col)
        fy >= 0.5f && row < n - 1 -> (1f - fy) to Gap(false, row, col)
        else -> null
    }
    val best = listOfNotNull(vertical, horizontal).minByOrNull { it.first } ?: return null
    return if (best.first < GAP_TAP_ZONE) best.second else null
}

/** How close to a slot boundary (fraction of a slot) a tap counts as the gap's: the gap
 * itself plus a margin into the squares, since the gap alone is a thin target. */
internal const val GAP_TAP_ZONE = 0.24f

private fun isPeer(col: Int, row: Int, selCol: Int, selRow: Int, dims: SudokuEngine.Dims): Boolean =
    col == selCol || row == selRow ||
        (dims.boxes && col / dims.roomWidth == selCol / dims.roomWidth && row / dims.roomHeight == selRow / dims.roomHeight)

private fun DrawScope.drawDigit(value: Int, cx: Float, cy: Float, textSize: Float, color: Color, bold: Boolean) {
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
