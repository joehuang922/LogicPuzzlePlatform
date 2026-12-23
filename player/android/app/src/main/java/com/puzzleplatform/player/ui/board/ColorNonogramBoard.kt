package com.puzzleplatform.player.ui.board

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.ColorNonogramEngine
import com.puzzleplatform.player.puzzle.ColorNonogramEngine.CROSSED
import com.puzzleplatform.player.puzzle.ColorNonogramEngine.UNSET
import com.puzzleplatform.player.puzzle.ColorNonogramHinter
import com.puzzleplatform.player.puzzle.NonogramEngine.ClueStatus
import com.puzzleplatform.player.puzzle.NonogramHinter
import com.puzzleplatform.player.ui.theme.themed

private val PAPER: Color get() = themed(Color.White)
private val BAND = Color(0xFFF2F2F2)
private val CORNER = Color(0xFFE8E8E8)
private val PREVIEW_GROUND: Color get() = themed(Color(0xFFD9D9D9))
private val PREVIEW_EDGE: Color get() = themed(Color(0xFFAAAAAA))
private val LINE_THIN: Color get() = themed(Color(0xFFBBBBBB))
private val LINE_THICK: Color get() = themed(Color(0xFF333333))
private val CROSS: Color get() = themed(Color(0xFF999999))
private val COORDS: Color get() = themed(Color(0xFFFAFAFA))
private val WRONG = Color(0xFFD32F2F)
private val HINT_FILL = Color(0x4DFFC107)
private val HINT_EDGE = Color(0xFF1976D2)

/** Room for one clue number in a band; a line too long for the widest band scrolls. */
private val DEPTH_PER_RUN = 14.dp
private val BAND_MIN = 84.dp
private val BAND_MAX = 176.dp
private val CLUE_TEXT_MIN = 10.dp

/** Opacity of a clue run that is painted and settled. */
private const val SETTLED_ALPHA = 0.3f

/**
 * Color Nonogram (type 71), the analog of the web's ColorNonogramBoard.tsx on
 * [NonogramBoard]'s layout: clue bands pinned to the left and top while the grid pans and
 * zooms under them, the picture so far in the corner, and a one-finger drag in a band to
 * scroll clues too long for it. Each clue number sits on its color.
 *
 * One finger paints with [tool] (a color, [CROSSED], or [UNSET] for the eraser) by
 * [ColorNonogramEngine.strokeFor]: only unset cells are filled, so a drag never overwrites
 * an answered cell.
 */
@Composable
fun ColorNonogramBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    liveValidate: Boolean,
    tool: Int,
    onSetCell: (col: Int, row: Int, state: Int) -> Unit,
    modifier: Modifier = Modifier,
    hintLines: List<NonogramHinter.Line> = emptyList(),
    hintCells: List<NonogramHinter.Placement> = emptyList(),
    showCoordinates: Boolean = false,
) {
    val board = remember(puzzle.id) { ColorNonogramEngine.parseBoard(puzzle) }
    val rows = board.rows
    val cols = board.cols
    if (rows == 0 || cols == 0) return

    val marks = remember(puzzle.id, userValues) { ColorNonogramEngine.marks(board, userValues) }
    val rowStatus = remember(marks) {
        board.rowClues.mapIndexed { r, clue -> ColorNonogramHinter.lineStatus(marks[r], clue, board.palette.size) }
    }
    val colStatus = remember(marks) {
        board.colClues.mapIndexed { c, clue ->
            ColorNonogramHinter.lineStatus(IntArray(rows) { marks[it][c] }, clue, board.palette.size)
        }
    }
    val rowWidths = remember(board) { board.rowClues.map { clue -> FloatArray(clue.size) { textWidthEm(clue[it].count.toString()) } } }
    val colWidths = remember(board) { board.colClues.map { clue -> FloatArray(clue.size) { textWidthEm(clue[it].count.toString()) } } }

    val values = rememberUpdatedState(userValues)
    val onSet = rememberUpdatedState(onSetCell)
    val currentTool = rememberUpdatedState(tool)
    val density = LocalDensity.current
    // Kept across a coordinates toggle, so the view stays where it was.
    val lastTransform = remember(puzzle.id) { arrayOfNulls<NonogramTransform>(1) }

    BoxWithConstraints(modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
        val side = boardSide(maxWidth)
        val px = with(density) { side.toPx() }
        val longest = maxOf(board.rowClues.maxOf { it.size }, board.colClues.maxOf { it.size }, 1)
        val band = with(density) { (DEPTH_PER_RUN * longest).coerceIn(BAND_MIN, BAND_MAX).toPx() }
        val rowCoord = if (showCoordinates) with(density) { 22.dp.toPx() } else 0f
        val colCoord = if (showCoordinates) with(density) { 16.dp.toPx() } else 0f
        val coordText = with(density) { 10.dp.toPx() }
        val minText = with(density) { CLUE_TEXT_MIN.toPx() }
        val right = px - rowCoord
        val bottom = px - colCoord

        val transform = remember(puzzle.id, px, showCoordinates) {
            with(density) {
                NonogramTransform(cols, rows, right - band, bottom - band, band, band, 40.dp.toPx(), 26.dp.toPx(), 18.dp.toPx())
            }.also { t ->
                lastTransform[0]?.let(t::adoptView)
                lastTransform[0] = t
            }
        }
        var version by remember(transform) { mutableStateOf(0) }
        val scroll = remember(puzzle.id) { ClueScroll() }
        val drag = remember(puzzle.id) { ColorStroke() }

        val input = Modifier.size(side).pointerInput(transform) {
            fun paint(cell: Pair<Int, Int>?) = drag.paint(cell, values.value) { c, r, v -> onSet.value(c, r, v) }
            detectBoardGestures(
                transformEnabled = transform.zoomable,
                drawEnabled = true,
                onTap = { off ->
                    val cell = transform.cellAt(off.x, off.y)
                    drag.start(cell, currentTool.value, values.value)
                    paint(cell)
                    drag.end()
                },
                onDragStart = { off ->
                    scroll.last = off
                    scroll.band = when {
                        off.x < band && off.y >= band && off.y < bottom -> ClueScroll.Band.ROWS
                        off.y < band && off.x >= band && off.x < right -> ClueScroll.Band.COLS
                        else -> ClueScroll.Band.NONE
                    }
                    if (scroll.band == ClueScroll.Band.NONE) {
                        val cell = transform.cellAt(off.x, off.y)
                        drag.start(cell, currentTool.value, values.value)
                        paint(cell)
                    }
                },
                onDrag = { off ->
                    val moved = off - scroll.last
                    scroll.last = off
                    when (scroll.band) {
                        ClueScroll.Band.NONE -> paint(transform.cellAt(off.x, off.y))
                        // Across the band scrolls its clues, along it pans the grid.
                        ClueScroll.Band.ROWS -> {
                            scroll.row = (scroll.row + moved.x).coerceIn(0f, scroll.maxRow)
                            transform.transform(off.x, off.y, 0f, moved.y, 1f)
                            version++
                        }
                        ClueScroll.Band.COLS -> {
                            scroll.col = (scroll.col + moved.y).coerceIn(0f, scroll.maxCol)
                            transform.transform(off.x, off.y, moved.x, 0f, 1f)
                            version++
                        }
                    }
                },
                onDragEnd = {
                    drag.end()
                    scroll.band = ClueScroll.Band.NONE
                },
                onTransform = { centroid, pan, zoom ->
                    transform.transform(centroid.x, centroid.y, pan.x, pan.y, zoom)
                    version++
                },
            )
        }

        Canvas(input) {
            version // read so the draw re-runs after a gesture
            val cell = transform.cellPx
            if (showCoordinates) drawRect(COORDS, Offset.Zero, Size(px, px))
            drawRect(CORNER, Offset.Zero, Size(band, band))
            drawRect(BAND, Offset(band, 0f), Size(right - band, band))
            drawRect(BAND, Offset(0f, band), Size(band, bottom - band))
            drawPictureSoFar(board, marks, band)

            clipRect(band, band, right, bottom) {
                translate(band + transform.panX, band + transform.panY) {
                    drawCells(board, marks, cell)
                    for (line in hintLines) {
                        if (line.isRow) drawRect(HINT_FILL, Offset(0f, line.index * cell), Size(cols * cell, cell))
                        else drawRect(HINT_FILL, Offset(line.index * cell, 0f), Size(cell, rows * cell))
                    }
                    for ((id, value) in hintCells) {
                        val at = Offset((id % cols) * cell, (id / cols) * cell)
                        if (value == CROSSED) {
                            drawCross(at, cell, HINT_EDGE, 0.1f)
                        } else {
                            val inset = Offset(cell * 0.14f, cell * 0.14f)
                            val square = Size(cell * 0.72f, cell * 0.72f)
                            drawRect(Color(board.ink(value).argb), at + inset, square)
                            drawRect(HINT_EDGE, at + inset, square, style = Stroke(cell * 0.1f))
                        }
                    }
                }
            }

            clipRect(band, 0f, right, band) {
                translate(left = band + transform.panX) {
                    var overflow = 0f
                    val maxText = (cell * 0.6f).coerceIn(18f, 38f)
                    board.colClues.forEachIndexed { c, clue ->
                        if (hintLines.any { !it.isRow && it.index == c }) drawRect(HINT_FILL, Offset(c * cell, 0f), Size(cell, band))
                        val line = NonogramClueLayout.col(colWidths[c], maxText, cell, band, minText)
                        overflow = maxOf(overflow, line.overflow)
                        val shift = minOf(scroll.col, line.overflow)
                        val slot = line.textSize * NonogramClueLayout.COL_SLOT_EM
                        clue.forEachIndexed { i, run ->
                            drawRun(
                                board.ink(run.color), run.count, colStatus[c][i],
                                Offset((c + 0.5f) * cell, line.centers[i] + shift), Size(cell * 0.94f, slot), line.textSize,
                            )
                        }
                        if (liveValidate && ClueStatus.ERROR in colStatus[c]) {
                            val top = (line.centers.first() + shift - slot / 2).coerceAtLeast(2f)
                            drawRect(WRONG, Offset(c * cell + 2f, top), Size(cell - 4f, band - top - 2f), style = Stroke(5f))
                        }
                    }
                    scroll.maxCol = overflow
                    scroll.col = scroll.col.coerceIn(0f, overflow)
                }
            }

            clipRect(0f, band, band, bottom) {
                translate(top = band + transform.panY) {
                    var overflow = 0f
                    val maxText = (cell * 0.6f).coerceIn(18f, 38f).coerceAtMost(cell * NonogramClueLayout.CROSS_FILL)
                    board.rowClues.forEachIndexed { r, clue ->
                        if (hintLines.any { it.isRow && it.index == r }) drawRect(HINT_FILL, Offset(0f, r * cell), Size(band, cell))
                        val line = NonogramClueLayout.row(rowWidths[r], maxText, band, minText)
                        overflow = maxOf(overflow, line.overflow)
                        val shift = minOf(scroll.row, line.overflow)
                        clue.forEachIndexed { i, run ->
                            // The gap between two numbers is split between their blocks, so blocks touch.
                            val width = (rowWidths[r][i] + NonogramClueLayout.ROW_GAP_EM) * line.textSize
                            drawRun(
                                board.ink(run.color), run.count, rowStatus[r][i],
                                Offset(line.centers[i] + shift, (r + 0.5f) * cell), Size(width, cell * 0.94f), line.textSize,
                            )
                        }
                        if (liveValidate && ClueStatus.ERROR in rowStatus[r]) {
                            val half = (rowWidths[r][0] + NonogramClueLayout.ROW_GAP_EM) * line.textSize / 2
                            val left = (line.centers.first() + shift - half).coerceAtLeast(2f)
                            drawRect(WRONG, Offset(left, r * cell + 2f), Size(band - left - 2f, cell - 4f), style = Stroke(5f))
                        }
                    }
                    scroll.maxRow = overflow
                    scroll.row = scroll.row.coerceIn(0f, overflow)
                }
            }

            if (showCoordinates) {
                clipRect(band, bottom, right, px) {
                    translate(band + transform.panX, bottom) { drawColCoordinates(cols, cell, colCoord, coordText) }
                }
                clipRect(right, band, px, bottom) {
                    translate(right, band + transform.panY) { drawRowCoordinates(rows, cell, rowCoord, coordText) }
                }
            }
        }
    }
}

/** The paint buttons under the board: one per color, the cross and the eraser. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ColorNonogramTools(puzzle: Puzzle, tool: Int, onTool: (Int) -> Unit, modifier: Modifier = Modifier) {
    val board = remember(puzzle.id) { ColorNonogramEngine.parseBoard(puzzle) }
    val scheme = MaterialTheme.colorScheme

    @Composable
    fun button(value: Int, face: String, label: String, ground: Color, ink: Color) {
        val on = tool == value
        Surface(
            onClick = { onTool(value) },
            modifier = Modifier.size(48.dp).semantics {
                contentDescription = label
                selected = on
            },
            shape = RoundedCornerShape(8.dp),
            color = ground,
            contentColor = ink,
            border = if (on) BorderStroke(4.dp, scheme.primary) else BorderStroke(1.dp, scheme.outline),
        ) {
            androidx.compose.foundation.layout.Box(contentAlignment = Alignment.Center) {
                Text(face, fontWeight = FontWeight.Bold)
            }
        }
    }
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        board.palette.forEachIndexed { i, name ->
            val ink = board.ink(i + 1)
            button(i + 1, if (tool == i + 1) "✓" else "", "Paint $name", Color(ink.argb), Color(ink.textArgb))
        }
        button(CROSSED, "✕", "Cross out", scheme.surface, scheme.onSurface)
        button(UNSET, "⌫", "Erase", scheme.surface, scheme.onSurface)
    }
}

private fun DrawScope.drawCells(board: ColorNonogramEngine.Board, marks: List<IntArray>, cell: Float) {
    val w = board.cols * cell
    val h = board.rows * cell
    drawRect(PAPER, Offset.Zero, Size(w, h))
    marks.forEachIndexed { r, row ->
        row.forEachIndexed { c, v ->
            val at = Offset(c * cell, r * cell)
            when {
                v == CROSSED -> drawCross(at, cell, CROSS, 0.08f)
                v != UNSET -> drawRect(Color(board.ink(v).argb), at + Offset(cell * 0.04f, cell * 0.04f), Size(cell * 0.92f, cell * 0.92f))
            }
        }
    }
    for (r in 0..board.rows) {
        val major = r % 5 == 0 || r == board.rows
        drawLine(if (major) LINE_THICK else LINE_THIN, Offset(0f, r * cell), Offset(w, r * cell), if (major) 2f else 1f)
    }
    for (c in 0..board.cols) {
        val major = c % 5 == 0 || c == board.cols
        drawLine(if (major) LINE_THICK else LINE_THIN, Offset(c * cell, 0f), Offset(c * cell, h), if (major) 2f else 1f)
    }
}

private fun DrawScope.drawCross(at: Offset, cell: Float, color: Color, width: Float) {
    val a = cell * 0.28f
    val b = cell - a
    drawLine(color, at + Offset(a, a), at + Offset(b, b), cell * width, cap = StrokeCap.Round)
    drawLine(color, at + Offset(b, a), at + Offset(a, b), cell * width, cap = StrokeCap.Round)
}

/** A clue number on its color, faded once settled. */
private fun DrawScope.drawRun(
    ink: ColorNonogramEngine.Ink,
    count: Int,
    status: ClueStatus,
    center: Offset,
    size: Size,
    textSize: Float,
) {
    val alpha = if (status == ClueStatus.SATISFIED) SETTLED_ALPHA else 1f
    drawRect(Color(ink.argb).copy(alpha = alpha), center - Offset(size.width / 2, size.height / 2), size)
    drawClueText(count.toString(), center.x, center.y, textSize, Color(ink.textArgb).copy(alpha = alpha))
}

/** The painted cells in miniature, in the corner between the clue bands. */
private fun DrawScope.drawPictureSoFar(board: ColorNonogramEngine.Board, marks: List<IntArray>, band: Float) {
    val dot = band * 0.76f / maxOf(board.cols, board.rows)
    val size = Size(dot * board.cols, dot * board.rows)
    val at = Offset((band - size.width) / 2, (band - size.height) / 2)
    drawRect(PREVIEW_GROUND, at, size)
    marks.forEachIndexed { r, row ->
        row.forEachIndexed { c, v ->
            if (v != UNSET) {
                drawRect(if (v == CROSSED) PAPER else Color(board.ink(v).argb), at + Offset(c * dot, r * dot), Size(dot, dot))
            }
        }
    }
    drawRect(PREVIEW_EDGE, at, size, style = Stroke(1f))
}

/** One paint gesture: its stroke is fixed by the first cell it touches. */
private class ColorStroke {
    private var stroke: ColorNonogramEngine.Stroke? = null
    private var last: Pair<Int, Int>? = null

    fun start(cell: Pair<Int, Int>?, tool: Int, values: Map<String, Int>) {
        last = null
        stroke = cell?.let { (c, r) -> ColorNonogramEngine.strokeFor(tool, values["$c,$r"] ?: UNSET) }
    }

    fun paint(cell: Pair<Int, Int>?, values: Map<String, Int>, set: (Int, Int, Int) -> Unit) {
        val s = stroke ?: return
        if (cell == null || cell == last) return
        last = cell
        val (c, r) = cell
        val mark = values["$c,$r"] ?: UNSET
        if (s.apply(mark) != mark) set(c, r, s.apply(mark))
    }

    fun end() {
        stroke = null
        last = null
    }
}
