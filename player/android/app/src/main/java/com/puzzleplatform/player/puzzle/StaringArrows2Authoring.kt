package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.StaringArrows2Engine.Board
import kotlinx.serialization.json.JsonObject

/**
 * Pure helpers for authoring a Staring Arrows 2 question in the Admin screen, the analog
 * of frontend/src/components/StaringArrows2Editor.tsx: tap a cell to cycle it white ->
 * black -> 0 -> 1 -> 2 -> 3 -> 4 -> white, add or remove rows and columns at the edges.
 * The draft is the engine's [Board].
 *
 * [formatProblems] ports staringArrows2FormatProblems (the API rejects them, so they block
 * saving); [problems] adds the overridable misread warnings.
 *
 * Kept free of Android/Compose types so it's unit-testable.
 */
object StaringArrows2Authoring {

    const val PUZZLE_TYPE = 60

    private const val WHITE = StaringArrows2Engine.WHITE
    private val EDIT_CYCLE = listOf(WHITE, StaringArrows2Engine.BLACK, 0, 1, 2, 3, 4)

    fun draftFromCanon(canon: JsonObject): Board = StaringArrows2Engine.boardFromCanon(canon)

    fun canonFromDraft(draft: Board): JsonObject = StaringArrows2Engine.canonOf(draft)

    /** A throwaway puzzle carrying [draft] as its canon, for the review board (id keys its zoom). */
    fun previewPuzzle(draft: Board): Puzzle = Puzzle(
        id = "admin-staring-arrows-2-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "staring-arrows-2",
        puzzleTypeJpLabel = "見つめあう矢印2",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    /** An all-white [rows] x [cols] board. */
    fun empty(rows: Int, cols: Int): Board = Board(List(rows) { List(cols) { WHITE } })

    /** The next value in the editor cycle (port of cycleEditorCell). */
    fun nextValue(v: Int, step: Int = 1): Int {
        val i = EDIT_CYCLE.indexOf(v).coerceAtLeast(0)
        return EDIT_CYCLE[(i + step + EDIT_CYCLE.size) % EDIT_CYCLE.size]
    }

    /** Cycle cell (row, col); off the board, unchanged. */
    fun cycleCell(draft: Board, row: Int, col: Int): Board {
        val v = draft.at(row, col) ?: return draft
        return Board(draft.cells.mapIndexed { r, line ->
            if (r != row) line else line.mapIndexed { c, old -> if (c == col) nextValue(v) else old }
        })
    }

    fun addRow(draft: Board, top: Boolean = false) = Board(draft.cells.plusEdgeRow(top, draft.cols, WHITE))

    fun addCol(draft: Board, left: Boolean = false) = Board(draft.cells.plusEdgeCol(left, WHITE))

    /** Drop the top or bottom row. Keeps two rows. */
    fun removeRow(draft: Board, top: Boolean = false) =
        if (draft.rows <= 2) draft else Board(draft.cells.minusEdgeRow(top))

    fun removeCol(draft: Board, left: Boolean = false) =
        if (draft.cols <= 2) draft else Board(draft.cells.minusEdgeCol(left))

    fun formatProblems(draft: Board): List<String> = StaringArrows2Engine.formatProblems(draft).map { it.message }

    /** Everything that turns a batch tile red: the format problems, then misread warnings. */
    fun problems(draft: Board): List<String> =
        formatProblems(draft) + StaringArrows2Engine.warnings(draft).map { it.message }

    /** Cells (row, col) to frame on the review board. */
    fun problemCells(draft: Board): Set<Pair<Int, Int>> =
        StaringArrows2Engine.formatProblems(draft).mapNotNull { it.cell }.toSet()
}
