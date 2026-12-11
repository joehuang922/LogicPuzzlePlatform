package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.BlockKakuroRules
import com.puzzleplatform.player.puzzle.KakuroEngine
import com.puzzleplatform.player.ui.theme.themed

private val GRID_BG: Color get() = themed(Color.White)
private val LINE: Color get() = themed(Color.Black)
private val CLUE_BG: Color get() = themed(Color(0xFF333333))
private val CLUE_DIAG: Color get() = themed(Color(0xFF555555))
private val CLUE_TEXT: Color get() = themed(Color.White)
private val CLUE_ERROR = Color(0xFFFF6B6B)
private val USER_COLOR: Color get() = themed(Color(0xFF222222))
private val CONFLICT_COLOR = Color(0xFFCC0000)
private val SELECT_FILL: Color get() = themed(Color(0xFFE0E8FF))
private val ERROR_FILL = Color(0xFFFFE0E0)
private val SELECT_OUTLINE = Color(0xFF4A7BFF)
private val BLOCK_LINE: Color get() = themed(Color(0xFF222222))
private val BLOCK_SUM: Color get() = themed(Color(0xFF222222))
private val BLOCK_ERROR = Color(0xFFCC0000)

/**
 * Compose Canvas renderer for Kakuro, the analog of
 * frontend/src/components/KakuroBoard.tsx.
 *
 * Draws an m x n grid: clue cells are dark with a diagonal split and up to two
 * sums (right in the upper-right, down in the lower-left); empty cells are white
 * with the player's digit. When [liveValidate] is on, cells/clues in a certain
 * violation are tinted red.
 *
 * Rendering + tap hit-testing run through [ZoomableBoard], which supplies the
 * (possibly zoomed) cell size and handles pinch/pan — so big Kakuro grids stay
 * legible on a phone. Tapping an empty cell selects it; the caller renders a
 * [DigitBar] to enter values.
 *
 * With [selectAnyCell] (the Admin review editor) clue cells are selectable too, and
 * the selected cell is outlined so a dark clue cell shows it.
 *
 * A Block Kakuro canon (type 62) adds blocks: each is outlined with a thick line and
 * its sum drawn small in its bottom-right cell, red once live validation finds the
 * block broken. The block editor recolours blocks with [blockColors] (by index),
 * draws the rectangle being dragged as [pendingBlock], and takes drags through
 * [onDrawStart]/[onDrawTo]/[onDrawEnd] (see [ZoomableBoard]).
 */
@Composable
fun KakuroBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    liveValidate: Boolean,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    modifier: Modifier = Modifier,
    selectAnyCell: Boolean = false,
    blockColors: Map<Int, Color> = emptyMap(),
    pendingBlock: BlockKakuroRules.Block? = null,
    onDrawStart: ((cell: Pair<Int, Int>?) -> Unit)? = null,
    onDrawTo: ((cell: Pair<Int, Int>?) -> Unit)? = null,
    onDrawEnd: (() -> Unit)? = null,
) {
    // Keyed on the canon too: the Admin review editor changes it under a stable id.
    val cells = remember(puzzle.id, puzzle.canonRepr) { KakuroEngine.parseCells(puzzle) }
    val blocks = remember(puzzle.id, puzzle.canonRepr) { KakuroEngine.parseBlocks(puzzle) }
    val rows = cells.size
    val cols = cells.maxOfOrNull { it.size } ?: 0
    if (rows == 0 || cols == 0) return

    val analysis = if (liveValidate) KakuroEngine.analyze(puzzle, userValues) else null
    val cellErrors = analysis?.cellErrors ?: emptySet()
    val clueErrors = analysis?.clueErrors ?: emptySet()
    val blockErrors = analysis?.blockErrors ?: emptySet()

    ZoomableBoard(
        cols = cols,
        rows = rows,
        resetKey = puzzle.id,
        modifier = modifier,
        onDrawStart = onDrawStart,
        onDrawTo = onDrawTo,
        onDrawEnd = onDrawEnd,
        onTapCell = { col, row ->
            val tapped = cells.getOrNull(row)?.getOrNull(col)
            if (tapped is KakuroEngine.Cell.Empty || (selectAnyCell && tapped != null)) {
                val key = "$col,$row"
                onSelectCell(if (selectedCell == key) null else key)
            }
        },
    ) { cell ->
        val boardW = cols * cell
        val boardH = rows * cell
        drawRect(color = GRID_BG, topLeft = Offset(0f, 0f), size = Size(boardW, boardH))

        val clueTextSize = cell * 0.3f
        val valueTextSize = cell * 0.55f

        for (row in 0 until rows) {
            val rowCells = cells[row]
            for (col in 0 until cols) {
                val x = col * cell
                val y = row * cell
                val c = rowCells.getOrNull(col)
                val key = "$col,$row"
                when (c) {
                    is KakuroEngine.Cell.Clue -> {
                        drawRect(CLUE_BG, topLeft = Offset(x, y), size = Size(cell, cell))
                        drawLine(CLUE_DIAG, Offset(x, y), Offset(x + cell, y + cell), 1f)
                        c.right?.let {
                            val err = clueErrors.contains("$key:right")
                            drawText(it.toString(), x + cell * 0.72f, y + cell * 0.35f, clueTextSize, if (err) CLUE_ERROR else CLUE_TEXT, bold = true)
                        }
                        c.down?.let {
                            val err = clueErrors.contains("$key:down")
                            drawText(it.toString(), x + cell * 0.28f, y + cell * 0.7f, clueTextSize, if (err) CLUE_ERROR else CLUE_TEXT, bold = true)
                        }
                    }
                    is KakuroEngine.Cell.Empty -> {
                        val fill = when {
                            selectedCell == key -> SELECT_FILL
                            cellErrors.contains(key) -> ERROR_FILL
                            else -> null
                        }
                        fill?.let { drawRect(it, topLeft = Offset(x, y), size = Size(cell, cell)) }
                        val v = userValues[key] ?: 0
                        if (v > 0) {
                            val color = if (cellErrors.contains(key)) CONFLICT_COLOR else USER_COLOR
                            drawText(v.toString(), x + cell / 2, y + cell / 2, valueTextSize, color, bold = true)
                        }
                    }
                    null -> {} // ragged row padding
                }
            }
        }

        // Grid lines (thicker outer border).
        val thin = 1f
        val thick = 4f
        for (r in 0..rows) {
            val p = r * cell
            drawLine(LINE, Offset(0f, p), Offset(boardW, p), if (r == 0 || r == rows) thick else thin)
        }
        for (col in 0..cols) {
            val p = col * cell
            drawLine(LINE, Offset(p, 0f), Offset(p, boardH), if (col == 0 || col == cols) thick else thin)
        }

        // Blocks: a thick outline just inside the grid lines (so two blocks sharing an
        // edge both show), the sum small in the bottom-right corner.
        val blockStroke = maxOf(3f, cell * 0.08f)
        val sumTextSize = cell * 0.27f
        fun outline(b: BlockKakuroRules.Block, color: Color) {
            val inset = blockStroke / 2
            drawRect(
                color,
                topLeft = Offset(b.left * cell + inset, b.top * cell + inset),
                size = Size(b.cols * cell - blockStroke, b.rows * cell - blockStroke),
                style = Stroke(blockStroke),
            )
        }
        blocks.forEachIndexed { i, b ->
            outline(b, blockColors[i] ?: BLOCK_LINE)
            b.sum?.let {
                val color = blockColors[i] ?: if (i in blockErrors) BLOCK_ERROR else BLOCK_SUM
                drawText(it.toString(), (b.right + 0.76f) * cell, (b.bottom + 0.78f) * cell, sumTextSize, color, bold = true)
            }
        }
        pendingBlock?.let { outline(it, SELECT_OUTLINE) }

        if (selectAnyCell) {
            selectedCell?.split(",")?.mapNotNull { it.toIntOrNull() }?.takeIf { it.size == 2 }?.let { (c, r) ->
                val inset = thick / 2
                drawRect(
                    SELECT_OUTLINE,
                    topLeft = Offset(c * cell + inset, r * cell + inset),
                    size = Size(cell - thick, cell - thick),
                    style = Stroke(thick),
                )
            }
        }
    }
}

/** Draw text centered at (cx, cy). */
private fun DrawScope.drawText(
    text: String,
    cx: Float,
    cy: Float,
    textSize: Float,
    color: Color,
    bold: Boolean,
) {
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
    drawContext.canvas.nativeCanvas.drawText(text, cx, cy - (fm.ascent + fm.descent) / 2, paint)
}
