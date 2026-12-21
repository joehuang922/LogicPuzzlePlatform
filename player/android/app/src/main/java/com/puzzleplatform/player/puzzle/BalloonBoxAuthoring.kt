package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.BalloonBoxEngine.Board
import com.puzzleplatform.player.puzzle.BalloonBoxEngine.GREY
import kotlinx.serialization.json.JsonObject

/**
 * Pure helpers for authoring a Balloon Box question in the Admin screen, the analog of
 * frontend/src/components/BalloonBoxEditor.tsx. The draft is the [BalloonBoxEngine.Board].
 *
 * A cell toggles grey / white (a grey cell loses its number) or takes a number (which
 * makes it white; null clears it). Rows and columns are added (white) or removed at any
 * edge. [formatProblems] mirrors balloonBoxFormatProblems (and the API) and blocks saving;
 * [problems] adds the misread warnings an admin may override (balloonBoxWarnings).
 *
 * Kept free of Android/Compose types so it's unit-testable.
 */
object BalloonBoxAuthoring {

    const val PUZZLE_TYPE = 70

    fun draftFromCanon(canon: JsonObject): Board = BalloonBoxEngine.boardFromCanon(canon)

    fun canonFromDraft(draft: Board): JsonObject = BalloonBoxEngine.canonOf(draft)

    /** A throwaway puzzle carrying [draft] as its canon, for the review board (id keys its zoom). */
    fun previewPuzzle(draft: Board): Puzzle = Puzzle(
        id = "admin-balloon-box-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "balloon-box",
        puzzleTypeJpLabel = "風船箱",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    /** A number: positive, blank (or 0) is none. */
    fun parseNumber(text: String): Int? = text.filter { it.isDigit() }.take(3).toIntOrNull()?.takeIf { it > 0 }

    private fun set(draft: Board, r: Int, c: Int, v: Int): Board {
        if (r !in 0 until draft.rows || c !in 0 until draft.cells[r].size) return draft
        return Board(draft.cells.mapIndexed { i, row -> if (i != r) row else row.mapIndexed { j, x -> if (j == c) v else x } })
    }

    /** Grey <-> white; a numbered cell turns grey and loses its number. */
    fun toggleGrey(draft: Board, r: Int, c: Int): Board = set(draft, r, c, if (draft.value(r, c) == GREY) 0 else GREY)

    /** Set (or with null clear) a cell's number; the cell becomes white. */
    fun setNumber(draft: Board, r: Int, c: Int, n: Int?): Board = set(draft, r, c, n?.takeIf { it > 0 } ?: 0)

    fun addRow(draft: Board, top: Boolean = false) = Board(draft.cells.plusEdgeRow(top, draft.cols, 0))

    fun addCol(draft: Board, left: Boolean = false) = Board(draft.cells.plusEdgeCol(left, 0))

    /** Drop the top or bottom row. Keeps at least two rows. */
    fun removeEdgeRow(draft: Board, top: Boolean) = if (draft.rows <= 2) draft else Board(draft.cells.minusEdgeRow(top))

    /** Drop the left or right column. Keeps at least two columns. */
    fun removeEdgeCol(draft: Board, left: Boolean) = if (draft.cols <= 2) draft else Board(draft.cells.minusEdgeCol(left))

    /** A problem, with the cell it marks on the board (null for the whole board). */
    data class Problem(val message: String, val r: Int? = null, val c: Int? = null)

    /** Port of balloonBoxFormatProblems: the API rejects these, so they block saving. */
    fun formatProblemCells(draft: Board): List<Problem> = buildList {
        val cols = draft.cols
        if (draft.rows == 0 || cols == 0) {
            add(Problem("The grid is empty"))
            return@buildList
        }
        if (draft.cells.any { it.size != cols }) add(Problem("The rows are not all the same length"))
        draft.cells.forEachIndexed { r, row ->
            row.forEachIndexed { c, v -> if (v < GREY) add(Problem("Cell (${r + 1}, ${c + 1}) holds $v", r, c)) }
        }
    }

    /** Port of balloonBoxWarnings: misreads an admin may override. */
    fun warningCells(draft: Board): List<Problem> = buildList {
        val numbers = draft.numbers()
        val greys = draft.cells.sumOf { row -> row.count { it == GREY } }
        if (numbers.isEmpty()) add(Problem("No numbers"))
        if (greys == 0) add(Problem("No grey cells"))
        val sum = numbers.sumOf { (r, c) -> draft.value(r, c) }
        if (numbers.isNotEmpty() && greys > 0 && sum != greys) {
            add(Problem("The numbers add up to $sum, but there are $greys grey cells"))
        }
        val empty = BalloonBoxEngine.state(draft.rows, draft.cols, emptyMap())
        val largest = BalloonBoxEngine.balloons(draft, empty).cells.maxOfOrNull { it.size } ?: 0
        for ((r, c) in numbers) {
            val n = draft.value(r, c)
            if (n > largest) add(Problem("The $n is bigger than the largest grey area ($largest)", r, c))
        }
    }

    fun formatProblems(draft: Board): List<String> = formatProblemCells(draft).map { it.message }

    /** Everything that turns a batch tile red: the format problems, then misread warnings. */
    fun problems(draft: Board): List<String> {
        if (draft.rows < 2 || draft.cols < 2) return listOf("No grid")
        val format = formatProblems(draft)
        return if (format.isNotEmpty()) format else warningCells(draft).map { it.message }
    }
}
