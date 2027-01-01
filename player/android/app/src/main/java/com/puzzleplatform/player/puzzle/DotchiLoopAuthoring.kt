package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.CountryRoadEngine.Board
import kotlinx.serialization.json.JsonObject

/**
 * Pure helpers for authoring a Dotchi Loop question in the Admin screen, the analog of
 * frontend/src/components/DotchiLoopEditor.tsx. The board is Country Road's walls format with
 * circles in the cells (0 none, 1 white, 2 black), so the draft is a [CountryRoadEngine.Board]
 * and walls and rows / columns edit through [CountryRoadAuthoring]. A tap in Circles mode
 * cycles a cell none -> white -> black -> none.
 *
 * Kept free of Android/Compose types so it's unit-testable.
 */
object DotchiLoopAuthoring {

    const val PUZZLE_TYPE = 77

    /** The canon's board with every grid made exactly the cells' size and circles in 0..2. */
    fun draftFromCanon(canon: JsonObject): Board {
        val b = CountryRoadAuthoring.draftFromCanon(canon)
        return b.copy(cells = b.cells.map { row -> row.map { if (it in 1..2) it else 0 } })
    }

    fun canonFromDraft(draft: Board): JsonObject = CountryRoadAuthoring.canonFromDraft(draft)

    /** A throwaway puzzle carrying [draft] as its canon, for the review board (id keys its zoom). */
    fun previewPuzzle(draft: Board): Puzzle = Puzzle(
        id = "admin-dotchi-loop-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "dotchi-loop",
        puzzleTypeJpLabel = "ドッチループ",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    /** Cycle the cell's circle: none -> white -> black -> none. */
    fun cycleCircle(draft: Board, r: Int, c: Int): Board {
        if (r !in 0 until draft.rows || c !in 0 until draft.cols) return draft
        return draft.copy(cells = draft.cells.mapIndexed { i, row ->
            if (i != r) row else row.mapIndexed { j, v -> if (j == c) (v + 1) % 3 else v }
        })
    }

    fun toggleWall(draft: Board, key: String) = CountryRoadAuthoring.toggleWall(draft, key)

    fun addRow(draft: Board, top: Boolean = false) = CountryRoadAuthoring.addRow(draft, top)

    fun addCol(draft: Board, left: Boolean = false) = CountryRoadAuthoring.addCol(draft, left)

    fun removeEdgeRow(draft: Board, top: Boolean) = CountryRoadAuthoring.removeEdgeRow(draft, top)

    fun removeEdgeCol(draft: Board, left: Boolean) = CountryRoadAuthoring.removeEdgeCol(draft, left)

    /** Port of dotchiLoopFormatProblems: Country Road's checks of the walls; they block saving. */
    fun formatProblemCells(draft: Board): List<CountryRoadAuthoring.Problem> =
        CountryRoadAuthoring.formatProblemCells(draft.copy(cells = draft.cells.map { row -> row.map { 0 } }))

    fun formatProblems(draft: Board): List<String> = formatProblemCells(draft).map { it.message }

    /** Port of dotchiLoopWarnings: misreads an admin may override. */
    fun warningCells(draft: Board): List<CountryRoadAuthoring.Problem> = buildList {
        if (DotchiLoopEngine.cellsWith(draft, DotchiLoopEngine.WHITE).isEmpty()) add(CountryRoadAuthoring.Problem("No white circles", 0, 0))
        if (CountryRoadEngine.rooms(draft).second <= 1) add(CountryRoadAuthoring.Problem("Only one room", 0, 0))
    }

    /** Everything that turns a batch tile red: the format problems, then misread warnings. */
    fun problems(draft: Board): List<String> {
        if (draft.rows < 2 || draft.cols < 2) return listOf("No grid")
        val format = formatProblems(draft)
        return if (format.isNotEmpty()) format else warningCells(draft).map { it.message }
    }
}
