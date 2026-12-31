package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * The editable grid of a sukoro being authored: cells[r][c] is a given (1-4) or
 * [SukoroAuthoring.BLANK] (0) for none. Always rectangular.
 */
data class SukoroDraft(val cells: List<List<Int>> = emptyList()) {
    val rows: Int get() = cells.size
    val cols: Int get() = cells.firstOrNull()?.size ?: 0

    fun cellAt(col: Int, row: Int): Int? = cells.getOrNull(row)?.getOrNull(col)
}

/**
 * Pure helpers for authoring a Sukoro question in the Admin screen, the analog of
 * frontend/src/components/SukoroEditor.tsx: select a cell, set its given,
 * add or delete rows and columns. [formatProblems] ports sukoroFormatProblems (the
 * API rejects them); [problems] adds the overridable misread warnings
 * (sukoroWarnings).
 *
 * Kept free of Android/Compose types so it's unit-testable.
 */
object SukoroAuthoring {

    const val PUZZLE_TYPE = 74

    const val BLANK = 0

    /** Read a canon `{ cells }` into a draft, padding ragged rows with blanks. */
    fun draftFromCanon(canon: JsonObject): SukoroDraft {
        val raw = (canon["cells"] as? JsonArray)?.map { rowEl ->
            (rowEl as? JsonArray)?.map { (it as? JsonPrimitive)?.content?.toIntOrNull() ?: BLANK } ?: emptyList()
        } ?: emptyList()
        val cols = raw.maxOfOrNull { it.size } ?: 0
        return SukoroDraft(raw.map { row -> row.map { if (it in 1..SukoroEngine.MAX) it else BLANK } + List(cols - row.size) { BLANK } })
    }

    /** The canon `{ cells }` to POST. */
    fun canonFromDraft(draft: SukoroDraft): JsonObject = JsonObject(
        mapOf("cells" to JsonArray(draft.cells.map { row -> JsonArray(row.map { JsonPrimitive(it) }) }))
    )

    /** A throwaway puzzle carrying [draft] as its canon, for the review board (id keys its zoom). */
    fun previewPuzzle(draft: SukoroDraft): Puzzle = Puzzle(
        id = "admin-sukoro-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "sukoro",
        puzzleTypeJpLabel = "数コロ",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    /** Set the given at (col, row): 1-4, or null / anything else to clear. */
    fun setGiven(draft: SukoroDraft, col: Int, row: Int, given: Int?): SukoroDraft {
        if (draft.cellAt(col, row) == null) return draft
        val value = if (given in 1..SukoroEngine.MAX) given!! else BLANK
        return draft.copy(cells = draft.cells.mapIndexed { r, line ->
            if (r != row) line else line.mapIndexed { c, old -> if (c == col) value else old }
        })
    }

    fun addRow(draft: SukoroDraft, top: Boolean = false): SukoroDraft =
        draft.copy(cells = draft.cells.plusEdgeRow(top, draft.cols, BLANK))

    fun addCol(draft: SukoroDraft, left: Boolean = false): SukoroDraft =
        draft.copy(cells = draft.cells.plusEdgeCol(left, BLANK))

    /** Drop row [row] (a parser's phantom line). Keeps at least one row. */
    fun removeRow(draft: SukoroDraft, row: Int): SukoroDraft =
        if (draft.rows <= 1) draft else draft.copy(cells = draft.cells.filterIndexed { i, _ -> i != row })

    fun removeCol(draft: SukoroDraft, col: Int): SukoroDraft =
        if (draft.cols <= 1) draft
        else draft.copy(cells = draft.cells.map { r -> r.filterIndexed { i, _ -> i != col } })

    data class Problem(val message: String, val r: Int, val c: Int)

    /** Port of sukoroFormatProblems: the API rejects these, so they block saving. */
    fun formatProblemCells(draft: SukoroDraft): List<Problem> = buildList {
        val cols = draft.cols
        draft.cells.forEachIndexed { r, row ->
            if (row.size != cols) add(Problem("Row ${r + 1} has ${row.size} cells, not $cols", r, 0))
            row.forEachIndexed { c, v ->
                if (v !in BLANK..SukoroEngine.MAX) add(Problem("R${r + 1}C${c + 1}: $v is not a number from 1 to ${SukoroEngine.MAX}", r, c))
            }
        }
    }

    fun formatProblems(draft: SukoroDraft): List<String> = formatProblemCells(draft).map { it.message }

    /** Port of sukoroWarnings: suspicious but saveable once overridden. */
    fun warningCells(draft: SukoroDraft): List<Problem> = buildList {
        var count = 0
        for (r in 0 until draft.rows) for (c in 0 until draft.cols) {
            val v = draft.cells[r][c]
            if (v !in 1..SukoroEngine.MAX) continue
            count++
            val near = listOf(c to r + 1, c to r - 1, c + 1 to r, c - 1 to r).mapNotNull { (x, y) -> draft.cellAt(x, y) }
            if (v > near.size) add(Problem("R${r + 1}C${c + 1}: $v is more than its ${near.size} neighbours", r, c))
            if (v in near) add(Problem("R${r + 1}C${c + 1}: next to another $v", r, c))
        }
        if (count == 0) add(0, Problem("No givens", 0, 0))
    }

    /** Everything that turns a batch tile red: the format problems, then misread warnings. */
    fun problems(draft: SukoroDraft): List<String> {
        if (draft.rows == 0 || draft.cols == 0) return listOf("No cells")
        return formatProblems(draft) + warningCells(draft).map { it.message }
    }

    /** Cells (row, col) to mark on the review board. */
    fun problemCells(draft: SukoroDraft): Set<Pair<Int, Int>> =
        (formatProblemCells(draft) + warningCells(draft).filter { it.message != "No givens" }).map { it.r to it.c }.toSet()
}
