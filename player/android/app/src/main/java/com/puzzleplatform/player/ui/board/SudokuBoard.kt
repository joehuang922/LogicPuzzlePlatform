package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.ArrowSudokuEngine
import com.puzzleplatform.player.puzzle.DiagonalSudokuEngine
import com.puzzleplatform.player.puzzle.DiffOneSudokuEngine
import com.puzzleplatform.player.puzzle.FramedSudokuEngine
import com.puzzleplatform.player.puzzle.SudokuEngine
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine
import com.puzzleplatform.player.puzzle.ZigzagSudokuEngine
import com.puzzleplatform.player.ui.theme.themed

private val GRID_BG: Color get() = themed(Color.White)
private val LINE: Color get() = themed(Color.Black)
private val HINT_COLOR: Color get() = themed(Color.Black)
private val USER_COLOR: Color get() = themed(Color(0xFF888888))
private val NOTE_COLOR: Color get() = themed(Color(0xFF999999))
// Diagonal sudoku's dotted diagonals: a grid neutral, so board themes recolor it.
private val DIAGONAL: Color get() = themed(Color(0xFFAAAAAA))
private val CONFLICT_COLOR = Color(0xFFD32F2F)
private val SELECT_FILL = Color(0x9963A4FF)
private val PEER_FILL = Color(0x33BBDEFB)
// Hint highlight (docs/auto-solve): the next cell to fill, in amber.
private val HINT_FOCUS_FILL: Color get() = themed(Color(0xFFFFF59D))
// Arrow sudoku's review: the arrow being drawn, and cells with a format problem.
private val DRAWING_COLOR = Color(0xFF1976D2)
private val PROBLEM_FILL = Color(0x33D32F2F)

/**
 * Compose Canvas renderer for Sudoku, the analog of
 * frontend/src/components/SudokuBoard.tsx.
 *
 * Draws an N x N grid (thin cell / medium room / thick border lines; rooms are
 * roomWidth x roomHeight, 3x3 on a 9x9, up to 30x30), hint values in black, player
 * entries in grey (red when [liveValidate] and in conflict), and highlights the
 * selected cell + its row/col/room peers. Tapping a non-hint cell selects it; the
 * caller renders a [DigitBar] to enter values.
 *
 * Rendering + tap hit-testing run through [ZoomableBoard]. A 9x9 grid fits at the
 * max cell size on a phone, so it behaves like a plain fit-to-width board; a 16x16
 * to 30x30 board gets pinch-zoom and pan.
 *
 * Zigzag sudoku (type 52) passes [walls]: the nine irregular rooms replace the boxes
 * (thick walls drawn as stored, so a half-drawn wall in the admin review shows; peers,
 * conflicts and note layout use the rooms / 3x3). In the review, [onTapEdge] takes taps
 * instead of cell selection (Walls mode) with the inner edge nearest the tap.
 *
 * Diagonal sudoku (type 63) passes [diagonals]: both main diagonals are units too
 * (peers, conflicts) and are drawn dotted grey corner to corner, under the grid.
 *
 * Framed sudoku (type 65) passes [frames]: the sum cages on the standard 9x9, outlined by
 * dashed lines with each sum in its first cell's corner ([drawFramedCages]). A cage the
 * entries already break (wrong total when full, overshot when not) puts its filled cells
 * in conflict and reddens its sum; selecting a cell also highlights its cage. Notes in a
 * cell carrying a sum sit below the sum.
 *
 * Diff-1 sudoku (type 67) passes [lines]: double lines on the standard 9x9's edges, each
 * a white rounded bar outlined in ink over the grid line ([drawDoubleLines]). A pair the
 * entries break (a line between non-consecutive digits, consecutive digits without one)
 * puts both cells in conflict; the line is outlined red, a missing one shows a red dash.
 *
 * Arrow sudoku (type 72) passes [arrows]: each a circle, a line and a head under the grid
 * lines ([drawSudokuArrows]). An arrow the entries already break puts its filled cells in
 * conflict and turns red; selecting a cell also highlights its arrow, and digits get a
 * paper outline so they read on a line. In the review, [arrowInput] takes drags and taps
 * instead of cell selection (Arrows mode) and [problemCells] tints format problems.
 */
@Composable
fun SudokuBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    liveValidate: Boolean,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    modifier: Modifier = Modifier,
    // The hinted next cell ("col,row"), or null when no hint is shown.
    hintCell: String? = null,
    walls: ZigzagSudokuEngine.Walls? = null,
    onTapEdge: ((col: Float, row: Float) -> Unit)? = null,
    diagonals: Boolean = false,
    frames: FramedSudokuEngine.Frames? = null,
    lines: UnequalSudokuEngine.Signs? = null,
    arrows: List<List<Pair<Int, Int>>>? = null,
    arrowInput: ArrowInput? = null,
    problemCells: Set<String> = emptySet(),
) {
    val hints = remember(puzzle.id, puzzle.canonRepr) { SudokuEngine.parseHints(puzzle) }
    val dims = remember(puzzle.id) { SudokuEngine.dims(puzzle) }
    val n = dims.size
    val rooms = remember(walls) { walls?.let(ZigzagSudokuEngine::rooms) }
    val conflicts = when {
        !liveValidate -> emptySet()
        rooms != null -> ZigzagSudokuEngine.conflicts(ZigzagSudokuEngine.grid(hints, userValues), rooms)
        diagonals -> DiagonalSudokuEngine.conflicts(DiagonalSudokuEngine.grid(hints, userValues))
        frames != null -> FramedSudokuEngine.conflicts(FramedSudokuEngine.grid(hints, userValues), frames.cages)
        lines != null -> SudokuEngine.findConflicts(puzzle, userValues) +
            UnequalSudokuEngine.cellsOf(DiffOneSudokuEngine.brokenLines(DiffOneSudokuEngine.grid(hints, userValues), lines))
        arrows != null -> ArrowSudokuEngine.conflicts(ArrowSudokuEngine.grid(hints, userValues), arrows)
        else -> SudokuEngine.findConflicts(puzzle, userValues)
    }
    val brokenLines = if (lines != null && liveValidate) {
        DiffOneSudokuEngine.brokenLines(DiffOneSudokuEngine.grid(hints, userValues), lines)
    } else {
        emptySet()
    }
    val brokenHeads = if (frames != null && liveValidate) {
        FramedSudokuEngine.brokenCages(frames.cages, FramedSudokuEngine.grid(hints, userValues)).second
    } else {
        emptySet()
    }
    val brokenArrows = if (arrows != null && liveValidate) {
        ArrowSudokuEngine.brokenArrows(arrows, ArrowSudokuEngine.grid(hints, userValues)).second
    } else {
        emptySet()
    }

    val relay = LocalRelayCells.current
    ZoomableBoard(
        cols = n,
        rows = n,
        resetKey = puzzle.id,
        modifier = modifier,
        onTapPrecise = onTapEdge,
        onDrawStartPrecise = arrowInput?.onStart,
        onDrawToPrecise = arrowInput?.onMove,
        onDrawEnd = arrowInput?.onEnd,
        onTapCell = { col, row ->
            if (onTapEdge != null) return@ZoomableBoard // walls mode: the precise tap edits
            if (arrowInput != null) {
                arrowInput.onTap(col, row)
                return@ZoomableBoard
            }
            if (hints[row][col] > 0) return@ZoomableBoard // hints are locked
            val key = "$col,$row"
            onSelectCell(if (selectedCell == key) null else key)
        },
    ) { cell ->
        val boardSize = n * cell
        drawRect(color = GRID_BG, size = androidx.compose.ui.geometry.Size(boardSize, boardSize))
        drawRelayUnder(relay, { it * cell }, { it * cell }, cell)

        // Hint highlight, drawn under the selection/peer layer so a selected cell still
        // reads as selected.
        hintCell?.toColRow()?.let { (c, r) -> drawCellFill(c, r, cell, HINT_FOCUS_FILL) }

        for (key in problemCells) key.toColRow()?.let { (c, r) -> drawCellFill(c, r, cell, PROBLEM_FILL) }

        // Highlight selected cell + peers.
        selectedCell?.let { key ->
            val (selCol, selRow) = key.split(",").map { it.toInt() }
            drawPeerHighlights(selCol, selRow, cell, dims, rooms)
            if (diagonals) drawDiagonalPeers(selCol, selRow, cell, n)
            if (frames != null) {
                val id = frames.cageId[selRow][selCol]
                for (r in 0 until n) for (c in 0 until n) {
                    if (frames.cageId[r][c] == id && (r != selRow || c != selCol)) drawCellFill(c, r, cell, PEER_FILL)
                }
            }
            for (arrow in arrows.orEmpty()) {
                if ((selRow to selCol) !in arrow) continue
                for ((r, c) in arrow) if (r != selRow || c != selCol) drawCellFill(c, r, cell, PEER_FILL)
            }
            drawCellFill(selCol, selRow, cell, SELECT_FILL)
        }

        if (arrows != null) drawSudokuArrows(cell, arrows, brokenArrows)
        arrowInput?.let { if (it.drawing.isNotEmpty()) drawSudokuArrows(cell, listOf(it.drawing), color = DRAWING_COLOR) }

        if (diagonals) {
            val dots = PathEffect.dashPathEffect(floatArrayOf(2.dp.toPx(), 3.dp.toPx()))
            val w = 2.dp.toPx()
            drawLine(DIAGONAL, Offset(0f, 0f), Offset(boardSize, boardSize), w, pathEffect = dots)
            drawLine(DIAGONAL, Offset(boardSize, 0f), Offset(0f, boardSize), w, pathEffect = dots)
        }

        // Grid lines (thin=1, room=2, border=3 dp scaled to px): vertical room lines
        // every roomWidth columns, horizontal every roomHeight rows.
        val thin = 1.dp.toPx()
        val medium = 2.dp.toPx()
        val thick = 3.dp.toPx()
        fun stroke(i: Int, room: Int) = when {
            i == 0 || i == n -> thick
            i % room == 0 -> medium
            else -> thin
        }
        if (walls != null) {
            // Zigzag: thin cell lines, then the room walls and the frame thick on top.
            for (i in 1 until n) {
                val p = i * cell
                drawLine(LINE, Offset(0f, p), Offset(boardSize, p), thin)
                drawLine(LINE, Offset(p, 0f), Offset(p, boardSize), thin)
            }
            for (r in 0 until n) for (c in 0 until n) {
                if (r < n - 1 && walls.hAt(r, c)) {
                    drawLine(LINE, Offset(c * cell - thick / 2, (r + 1) * cell), Offset((c + 1) * cell + thick / 2, (r + 1) * cell), thick)
                }
                if (c < n - 1 && walls.vAt(r, c)) {
                    drawLine(LINE, Offset((c + 1) * cell, r * cell - thick / 2), Offset((c + 1) * cell, (r + 1) * cell + thick / 2), thick)
                }
            }
            for (p in listOf(0f, boardSize)) {
                drawLine(LINE, Offset(0f, p), Offset(boardSize, p), thick)
                drawLine(LINE, Offset(p, 0f), Offset(p, boardSize), thick)
            }
        } else {
            for (i in 0..n) {
                val p = i * cell
                drawLine(LINE, Offset(0f, p), Offset(boardSize, p), stroke(i, dims.roomHeight))
                drawLine(LINE, Offset(p, 0f), Offset(p, boardSize), stroke(i, dims.roomWidth))
            }
        }

        if (frames != null) drawFramedCages(cell, frames.cageId, frames.sums, brokenHeads, frames.walls)
        if (lines != null) drawDoubleLines(cell, lines, brokenLines)

        // Values.
        val textSize = cell * 0.55f
        for (row in 0 until n) {
            for (col in 0 until n) {
                val key = "$col,$row"
                val hint = hints[row][col]
                val value: Int
                val color: Color
                if (hint > 0) {
                    value = hint
                    color = if (conflicts.contains(key)) CONFLICT_COLOR else HINT_COLOR
                } else {
                    val entered = userValues[key] ?: 0
                    if (entered <= 0) {
                        // Empty cell: render pencil marks laid out like a room (3x3 on a
                        // 9x9: 1 2 3 / 4 5 6 / 7 8 9; roomWidth x roomHeight above).
                        for (digit in 1..n) {
                            if (userValues["n:$key:$digit"] == 1) {
                                val top = if ((frames?.sums?.getOrNull(row)?.getOrNull(col) ?: 0) > 0) framedSumFont(cell) + 2f else 0f
                                drawNote(digit, col, row, cell, dims, top)
                            }
                        }
                        continue
                    }
                    value = entered
                    color = if (conflicts.contains(key)) CONFLICT_COLOR else USER_COLOR
                }
                drawDigit(value, col, row, cell, textSize, color, bold = hint > 0, halo = arrows != null)
            }
        }
        drawRelayOver(relay, { it * cell }, { it * cell }, cell, bottomRight = frames != null)
    }
}

/** Parse a "col,row" cell key into a (col, row) pair, or null if malformed. */
private fun String.toColRow(): Pair<Int, Int>? {
    val parts = split(",")
    if (parts.size != 2) return null
    val col = parts[0].toIntOrNull() ?: return null
    val row = parts[1].toIntOrNull() ?: return null
    return col to row
}

/** Draw a single pencil-mark digit at its room-shaped sub-cell within cell (col,row). */
private fun DrawScope.drawNote(digit: Int, col: Int, row: Int, cell: Float, dims: SudokuEngine.Dims, top: Float = 0f) {
    // [top]: room kept clear at the cell's top (framed sudoku's sum); the marks fit below.
    val slotW = cell / dims.roomWidth
    val slotH = (cell - top) / dims.roomHeight
    val paint = android.graphics.Paint().apply {
        this.color = NOTE_COLOR.toArgb()
        this.textSize = minOf(slotH * 0.8f, slotW * if (digit > 9) 0.8f else 1.3f)
        this.textAlign = android.graphics.Paint.Align.CENTER
        this.isAntiAlias = true
        this.typeface = android.graphics.Typeface.DEFAULT
    }
    val sub = digit - 1
    val cx = col * cell + ((sub % dims.roomWidth) + 0.5f) * slotW
    val fm = paint.fontMetrics
    val cy = row * cell + top + (sub / dims.roomWidth + 0.5f) * slotH - (fm.ascent + fm.descent) / 2
    drawContext.canvas.nativeCanvas.drawText(digit.toString(), cx, cy, paint)
}

private fun DrawScope.drawCellFill(col: Int, row: Int, cell: Float, color: Color) {
    drawRect(
        color = color,
        topLeft = Offset(col * cell + 1, row * cell + 1),
        size = androidx.compose.ui.geometry.Size(cell - 2, cell - 2),
    )
}

private fun DrawScope.drawPeerHighlights(
    selCol: Int,
    selRow: Int,
    cell: Float,
    dims: SudokuEngine.Dims,
    rooms: Array<IntArray>?,
) {
    val n = dims.size
    for (c in 0 until n) if (c != selCol) drawCellFill(c, selRow, cell, PEER_FILL)
    for (r in 0 until n) if (r != selRow) drawCellFill(selCol, r, cell, PEER_FILL)
    if (rooms != null) {
        val id = rooms[selRow][selCol]
        for (r in 0 until n) for (c in 0 until n) {
            if (rooms[r][c] == id && (r != selRow || c != selCol)) drawCellFill(c, r, cell, PEER_FILL)
        }
        return
    }
    val boxCol = selCol / dims.roomWidth * dims.roomWidth
    val boxRow = selRow / dims.roomHeight * dims.roomHeight
    for (r in boxRow until boxRow + dims.roomHeight) {
        for (c in boxCol until boxCol + dims.roomWidth) {
            if (r != selRow || c != selCol) drawCellFill(c, r, cell, PEER_FILL)
        }
    }
}

/** Diagonal sudoku: the selected cell's diagonal(s), when it is on one. */
private fun DrawScope.drawDiagonalPeers(selCol: Int, selRow: Int, cell: Float, n: Int) {
    for (i in 0 until n) {
        if (selRow == selCol && i != selRow) drawCellFill(i, i, cell, PEER_FILL)
        if (selRow + selCol == n - 1 && i != selRow) drawCellFill(n - 1 - i, i, cell, PEER_FILL)
    }
}

private fun DrawScope.drawDigit(
    value: Int,
    col: Int,
    row: Int,
    cell: Float,
    textSize: Float,
    color: Color,
    bold: Boolean,
    halo: Boolean = false,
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
    val cx = col * cell + cell / 2
    // Vertically center: baseline offset by half the text height.
    val fm = paint.fontMetrics
    val cy = row * cell + cell / 2 - (fm.ascent + fm.descent) / 2
    if (halo) {
        val outline = android.graphics.Paint(paint).apply {
            this.color = GRID_BG.toArgb()
            style = android.graphics.Paint.Style.STROKE
            strokeWidth = cell * 0.075f
            strokeJoin = android.graphics.Paint.Join.ROUND
        }
        drawContext.canvas.nativeCanvas.drawText(value.toString(), cx, cy, outline)
    }
    drawContext.canvas.nativeCanvas.drawText(value.toString(), cx, cy, paint)
}
