package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonObject

/**
 * Authoring for Number Skeleton / Nansuke (type 69), the analog of
 * frontend/src/components/NumberSkeletonEditor.tsx. The draft is the canon itself
 * ([NumberSkeletonRules.Board]: cells, numbers).
 *
 * The editor may hold boards whose slots and numbers don't match yet; those are
 * [formatProblems] — listed, and a block on creating or saving (the API's semanticChecks
 * rejects them too). [problems] adds the overridable warning: a white cell in no slot.
 *
 * Kept free of Android/Compose types so it's unit-testable.
 */
object NumberSkeletonAuthoring {
    const val PUZZLE_TYPE = 69

    fun draftFromCanon(canon: JsonObject): NumberSkeletonRules.Board = NumberSkeletonRules.parse(canon)

    fun canonFromDraft(draft: NumberSkeletonRules.Board): JsonObject = NumberSkeletonRules.toCanon(draft)

    /**
     * A throwaway puzzle carrying [draft] as its canon, for the review board. Its id keys
     * the board's zoom, so it changes only with the grid size.
     */
    fun previewPuzzle(draft: NumberSkeletonRules.Board): Puzzle = Puzzle(
        id = "admin-number-skeleton-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "number-skeleton",
        puzzleTypeJpLabel = "ナンスケ",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    fun formatProblems(draft: NumberSkeletonRules.Board): List<String> = NumberSkeletonRules.formatProblems(draft)

    fun problems(draft: NumberSkeletonRules.Board): List<String> =
        formatProblems(draft) + NumberSkeletonRules.warnings(draft)

    /** Toggle (col, row) between white cell and black block. */
    fun toggleCell(draft: NumberSkeletonRules.Board, col: Int, row: Int): NumberSkeletonRules.Board {
        if (row !in 0 until draft.rows || col !in 0 until draft.cols) return draft
        return draft.copy(cells = draft.cells.mapIndexed { r, line ->
            if (r != row) line else line.mapIndexed { c, v -> if (c == col) 1 - v else v }
        })
    }

    /** Replace the number list from the editor's text: one number per line. */
    fun setNumbers(draft: NumberSkeletonRules.Board, text: String): NumberSkeletonRules.Board =
        draft.copy(numbers = NumberSkeletonRules.parseNumberLines(text))

    /** Add a white row at the top or bottom. */
    fun addRow(draft: NumberSkeletonRules.Board, top: Boolean = false): NumberSkeletonRules.Board =
        draft.copy(cells = draft.cells.plusEdgeRow(top, draft.cols, 1))

    /** Add a white column at the left or right. */
    fun addCol(draft: NumberSkeletonRules.Board, left: Boolean = false): NumberSkeletonRules.Board =
        draft.copy(cells = draft.cells.plusEdgeCol(left, 1))

    /** Drop the top or bottom row (a parser's phantom line). Keeps one row. */
    fun removeRow(draft: NumberSkeletonRules.Board, top: Boolean = false): NumberSkeletonRules.Board {
        if (draft.rows <= 1) return draft
        return draft.copy(cells = if (top) draft.cells.drop(1) else draft.cells.dropLast(1))
    }

    /** Drop the left or right column. Keeps one column. */
    fun removeCol(draft: NumberSkeletonRules.Board, left: Boolean = false): NumberSkeletonRules.Board {
        if (draft.cols <= 1) return draft
        return draft.copy(cells = draft.cells.map { if (left) it.drop(1) else it.dropLast(1) })
    }
}
