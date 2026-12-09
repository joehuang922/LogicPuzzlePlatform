package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.CountryRoadEngine.Board
import kotlinx.serialization.json.JsonObject

/**
 * Pure helpers for authoring a Dumbbell question in the Admin screen, the analog of
 * frontend/src/components/DumbbellEditor.tsx. The board is Country Road's, so the draft is a
 * [CountryRoadEngine.Board] and editing (walls, numbers, rows and columns at any edge) and the
 * format problems are [CountryRoadAuthoring]'s; [warningCells] ports dumbbellWarnings.
 *
 * Kept free of Android/Compose types so it's unit-testable.
 */
object DumbbellAuthoring {

    const val PUZZLE_TYPE = 57

    fun draftFromCanon(canon: JsonObject): Board = CountryRoadAuthoring.draftFromCanon(canon)

    fun canonFromDraft(draft: Board): JsonObject = CountryRoadAuthoring.canonFromDraft(draft)

    /** A throwaway puzzle carrying [draft] as its canon, for the review board (id keys its zoom). */
    fun previewPuzzle(draft: Board): Puzzle = Puzzle(
        id = "admin-dumbbell-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "dumbbell",
        puzzleTypeJpLabel = "ダンベル",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    fun parseNumber(text: String): Int? = CountryRoadAuthoring.parseNumber(text)

    fun setNumber(draft: Board, r: Int, c: Int, n: Int?) = CountryRoadAuthoring.setNumber(draft, r, c, n)

    fun toggleWall(draft: Board, key: String) = CountryRoadAuthoring.toggleWall(draft, key)

    fun addRow(draft: Board, top: Boolean = false) = CountryRoadAuthoring.addRow(draft, top)

    fun addCol(draft: Board, left: Boolean = false) = CountryRoadAuthoring.addCol(draft, left)

    fun removeEdgeRow(draft: Board, top: Boolean) = CountryRoadAuthoring.removeEdgeRow(draft, top)

    fun removeEdgeCol(draft: Board, left: Boolean) = CountryRoadAuthoring.removeEdgeCol(draft, left)

    /** Port of dumbbellFormatProblems (Country Road's): the API rejects these, so they block saving. */
    fun formatProblemCells(draft: Board): List<CountryRoadAuthoring.Problem> = CountryRoadAuthoring.formatProblemCells(draft)

    fun formatProblems(draft: Board): List<String> = formatProblemCells(draft).map { it.message }

    /** Port of dumbbellWarnings: misreads an admin may override. */
    fun warningCells(draft: Board): List<CountryRoadAuthoring.Problem> = buildList {
        val rows = draft.rows
        val cols = draft.cols
        for (r in 0 until rows) for (c in 0 until cols) {
            val n = draft.number(r, c)
            if (n in 1..2) {
                add(CountryRoadAuthoring.Problem("Number $n at R${r + 1}C${c + 1} is under 3 (a dumbbell covers 3+ cells)", r, c))
            } else if (n > maxOf(rows, cols)) {
                add(CountryRoadAuthoring.Problem("Number $n at R${r + 1}C${c + 1} is longer than the board", r, c))
            }
        }
        val (ids, count) = CountryRoadEngine.rooms(draft)
        val members = List(count) { ArrayList<Pair<Int, Int>>() }
        for (r in 0 until rows) for (c in 0 until cols) members[ids[r][c]].add(r to c)
        for (cells in members) {
            val fits = cells.any { (r1, c1) ->
                cells.any { (r2, c2) -> (r1 == r2 && kotlin.math.abs(c1 - c2) >= 2) || (c1 == c2 && kotlin.math.abs(r1 - r2) >= 2) }
            }
            if (!fits) {
                val (r, c) = cells[0]
                add(CountryRoadAuthoring.Problem("The room at R${r + 1}C${c + 1} can't hold a dumbbell's two ends", r, c))
            }
        }
    }

    /** Everything that turns a batch tile red: the format problems, then misread warnings. */
    fun problems(draft: Board): List<String> {
        if (draft.rows < 2 || draft.cols < 2) return listOf("No grid")
        val format = formatProblems(draft)
        return if (format.isNotEmpty()) format else warningCells(draft).map { it.message }
    }
}
