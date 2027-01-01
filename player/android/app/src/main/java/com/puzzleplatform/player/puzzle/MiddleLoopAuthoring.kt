package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.MiddleLoopEngine.Board
import com.puzzleplatform.player.puzzle.MiddleLoopEngine.Dot
import kotlinx.serialization.json.JsonObject

/**
 * Pure helpers for authoring a Middle Loop question in the Admin screen, the analog of
 * frontend/src/components/MiddleLoopEditor.tsx. The draft is the engine's own board.
 *
 * A tap adds or removes the dot at the nearest place. Rows and columns are added or removed at
 * the edges only, as for Kuralin: a miscounted grid shifts every dot, so there is no deleting
 * of a middle line.
 */
object MiddleLoopAuthoring {

    const val PUZZLE_TYPE = 76

    fun draftFromCanon(canon: JsonObject): Board = MiddleLoopEngine.boardFromCanon(canon)

    fun canonFromDraft(draft: Board): JsonObject = MiddleLoopEngine.canonOf(draft)

    /** A throwaway puzzle carrying [draft] as its canon, for the review board (id keys its zoom). */
    fun previewPuzzle(draft: Board): Puzzle = Puzzle(
        id = "admin-middle-loop-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "middle-loop",
        puzzleTypeJpLabel = "ミッドループ",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    /** Add a dot, or take it away when there is one. */
    fun toggleDot(draft: Board, dot: Dot): Board {
        if (dot in draft.dots) return draft.copy(dots = draft.dots.filter { it != dot })
        if (!MiddleLoopEngine.isDotPlace(draft.rows, draft.cols, dot)) return draft
        return draft.copy(dots = (draft.dots + dot).sortedWith(compareBy({ it.dr }, { it.dc })))
    }

    fun addRow(draft: Board, top: Boolean = false): Board =
        resized(draft, draft.rows + 1, draft.cols, edgeShift(top, add = true), 0)

    fun addCol(draft: Board, left: Boolean = false): Board =
        resized(draft, draft.rows, draft.cols + 1, 0, edgeShift(left, add = true))

    /** Drop the top or bottom row and the dots that no longer fit. Keeps at least two rows. */
    fun removeEdgeRow(draft: Board, top: Boolean): Board =
        if (draft.rows <= 2) draft else resized(draft, draft.rows - 1, draft.cols, edgeShift(top, add = false), 0)

    /** Drop the left or right column and the dots that no longer fit. Keeps at least two columns. */
    fun removeEdgeCol(draft: Board, left: Boolean): Board =
        if (draft.cols <= 2) draft else resized(draft, draft.rows, draft.cols - 1, 0, edgeShift(left, add = false))

    /** Resize, moving the dots by ([dr], [dc]) cells. */
    private fun resized(draft: Board, rows: Int, cols: Int, dr: Int, dc: Int) = Board(
        rows,
        cols,
        draft.dots.map { Dot(it.dr + 2 * dr, it.dc + 2 * dc) }.filter { MiddleLoopEngine.isDotPlace(rows, cols, it) },
    )

    data class Problem(val message: String, val dot: Dot)

    /** Port of middleLoopFormatProblems; the API rejects these. */
    fun formatProblemDots(draft: Board): List<Problem> = buildList {
        val seen = HashSet<Dot>()
        for (dot in draft.dots) {
            val (dr, dc) = dot
            if (!MiddleLoopEngine.isDotPlace(draft.rows, draft.cols, dot)) {
                val inside = dr >= 1 && dc >= 1 && dr < 2 * draft.rows && dc < 2 * draft.cols
                add(Problem("Dot at ($dr,$dc) is ${if (inside) "on a grid corner" else "not inside the board"}", dot))
            } else if (dot in seen) {
                add(Problem("Two dots at ($dr,$dc)", dot))
            }
            seen.add(dot)
        }
    }

    fun formatProblems(draft: Board): List<String> = formatProblemDots(draft).map { it.message }

    /** Everything that turns a batch tile red: the format problems, and a board without dots. */
    fun problems(draft: Board): List<String> = when {
        draft.rows == 0 || draft.cols == 0 -> listOf("No cells")
        draft.dots.isEmpty() -> listOf("No dots")
        else -> formatProblems(draft)
    }
}
