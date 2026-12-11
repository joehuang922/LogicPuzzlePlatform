package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.DotPlateEngine.Board
import kotlinx.serialization.json.JsonObject

/**
 * Pure helpers for authoring a Dot Plate question in the Admin screen, the analog of
 * frontend/src/components/DotPlateEditor.tsx: tap a grid point to toggle a dot, tap an
 * edge to toggle a given line, add or remove rows and columns at the edges. The draft is
 * the engine's [Board].
 *
 * [formatProblems] ports dotPlateFormatProblems (the API rejects them, so they block
 * saving); [problems] adds the overridable misread warnings.
 *
 * Kept free of Android/Compose types so it's unit-testable.
 */
object DotPlateAuthoring {

    const val PUZZLE_TYPE = 59

    fun draftFromCanon(canon: JsonObject): Board = DotPlateEngine.boardFromCanon(canon)

    fun canonFromDraft(draft: Board): JsonObject = DotPlateEngine.canonOf(draft)

    /** A throwaway puzzle carrying [draft] as its canon, for the review board (id keys its zoom). */
    fun previewPuzzle(draft: Board): Puzzle = Puzzle(
        id = "admin-dot-plate-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "dot-plate",
        puzzleTypeJpLabel = "点プレート",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    /** An empty [rows] x [cols] board: no dots, no given lines. */
    fun empty(rows: Int, cols: Int): Board = Board(
        List(rows + 1) { List(cols + 1) { 0 } },
        List(maxOf(rows - 1, 0)) { List(cols) { 0 } },
        List(rows) { List(maxOf(cols - 1, 0)) { 0 } },
    )

    private fun List<List<Int>>.toggled(r: Int, c: Int) =
        mapIndexed { i, row -> if (i != r) row else row.mapIndexed { j, old -> if (j == c) 1 - old else old } }

    /** Toggle the dot on grid point (row, col); off the board, unchanged. */
    fun toggleDot(draft: Board, row: Int, col: Int): Board =
        if (draft.dots.getOrNull(row)?.getOrNull(col) == null) draft else draft.copy(dots = draft.dots.toggled(row, col))

    /** Toggle the given line on edge [key] ("h:r,c" / "v:r,c"); unknown edges unchanged. */
    fun toggleLine(draft: Board, key: String): Board {
        val parts = key.drop(2).split(",").mapNotNull { it.toIntOrNull() }
        if (key.length < 3 || key[1] != ':' || parts.size != 2) return draft
        val (r, c) = parts
        return when (key[0]) {
            'h' -> if (draft.h.getOrNull(r)?.getOrNull(c) == null) draft else draft.copy(h = draft.h.toggled(r, c))
            'v' -> if (draft.v.getOrNull(r)?.getOrNull(c) == null) draft else draft.copy(v = draft.v.toggled(r, c))
            else -> draft
        }
    }

    /** A blank row at the top or bottom: a row of points, and its edges with no lines. */
    fun addRow(draft: Board, top: Boolean = false): Board = Board(
        draft.dots.plusEdgeRow(top, draft.cols + 1, 0),
        draft.h.plusEdgeRow(top, draft.cols, 0),
        draft.v.plusEdgeRow(top, maxOf(draft.cols - 1, 0), 0),
    )

    fun addCol(draft: Board, left: Boolean = false): Board = Board(
        draft.dots.plusEdgeCol(left, 0),
        draft.h.plusEdgeCol(left, 0),
        draft.v.plusEdgeCol(left, 0),
    )

    /** Drop the top or bottom row of cells. Keeps two rows. */
    fun removeRow(draft: Board, top: Boolean = false): Board {
        if (draft.rows <= 2) return draft
        return Board(draft.dots.minusEdgeRow(top), draft.h.minusEdgeRow(top), draft.v.minusEdgeRow(top))
    }

    fun removeCol(draft: Board, left: Boolean = false): Board {
        if (draft.cols <= 2) return draft
        return Board(draft.dots.minusEdgeCol(left), draft.h.minusEdgeCol(left), draft.v.minusEdgeCol(left))
    }

    fun formatProblems(draft: Board): List<String> = DotPlateEngine.formatProblems(draft).map { it.message }

    /** Everything that turns a batch tile red: the format problems, then misread warnings. */
    fun problems(draft: Board): List<String> =
        formatProblems(draft) + DotPlateEngine.warnings(draft).map { it.message }

    /** Grid points (row, col) to ring on the review board. */
    fun problemPoints(draft: Board): Set<Pair<Int, Int>> =
        DotPlateEngine.formatProblems(draft).mapNotNull { it.point }.toSet()
}
