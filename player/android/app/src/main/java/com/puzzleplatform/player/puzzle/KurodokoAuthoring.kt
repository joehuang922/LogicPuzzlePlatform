package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * The editable clue grid of a kurodoko being authored: cells[r][c] is a clue (1+) or
 * [KurodokoAuthoring.BLANK] (0) for none. Always rectangular.
 */
data class KurodokoDraft(val cells: List<List<Int>> = emptyList()) {
    val rows: Int get() = cells.size
    val cols: Int get() = cells.firstOrNull()?.size ?: 0

    fun cellAt(col: Int, row: Int): Int? = cells.getOrNull(row)?.getOrNull(col)
}

/**
 * Pure helpers for authoring a Kurodoko question in the Admin screen, the analog of
 * frontend/src/components/KurodokoEditor.tsx: select a cell, type its clue,
 * add or delete rows and columns. [formatProblems] ports kurodokoFormatProblems (the
 * API rejects them); [problems] adds the overridable misread warnings
 * (kurodokoWarnings).
 *
 * Kept free of Android/Compose types so it's unit-testable.
 */
object KurodokoAuthoring {

    const val PUZZLE_TYPE = 73

    const val BLANK = 0

    /** Read a canon `{ cells }` into a draft, padding ragged rows with blanks. */
    fun draftFromCanon(canon: JsonObject): KurodokoDraft {
        val raw = (canon["cells"] as? JsonArray)?.map { rowEl ->
            (rowEl as? JsonArray)?.map { (it as? JsonPrimitive)?.content?.toIntOrNull() ?: BLANK } ?: emptyList()
        } ?: emptyList()
        val cols = raw.maxOfOrNull { it.size } ?: 0
        return KurodokoDraft(raw.map { row -> row.map { if (it < BLANK) BLANK else it } + List(cols - row.size) { BLANK } })
    }

    /** The canon `{ cells }` to POST. */
    fun canonFromDraft(draft: KurodokoDraft): JsonObject = JsonObject(
        mapOf("cells" to JsonArray(draft.cells.map { row -> JsonArray(row.map { JsonPrimitive(it) }) }))
    )

    /** A throwaway puzzle carrying [draft] as its canon, for the review board (id keys its zoom). */
    fun previewPuzzle(draft: KurodokoDraft): Puzzle = Puzzle(
        id = "admin-kurodoko-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "kurodoko",
        puzzleTypeJpLabel = "黒どこ",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    /** Set the clue at (col, row): a positive number, or null / anything else to clear. */
    fun setClue(draft: KurodokoDraft, col: Int, row: Int, clue: Int?): KurodokoDraft {
        if (draft.cellAt(col, row) == null) return draft
        val value = if (clue != null && clue > 0) clue else BLANK
        return draft.copy(cells = draft.cells.mapIndexed { r, line ->
            if (r != row) line else line.mapIndexed { c, old -> if (c == col) value else old }
        })
    }

    /** Parse a typed clue's digits; blank -> null (no clue). */
    fun parseClue(text: String): Int? = text.filter { it.isDigit() }.take(3).toIntOrNull()

    fun addRow(draft: KurodokoDraft, top: Boolean = false): KurodokoDraft =
        draft.copy(cells = draft.cells.plusEdgeRow(top, draft.cols, BLANK))

    fun addCol(draft: KurodokoDraft, left: Boolean = false): KurodokoDraft =
        draft.copy(cells = draft.cells.plusEdgeCol(left, BLANK))

    /** Drop row [row] (a parser's phantom line). Keeps at least one row. */
    fun removeRow(draft: KurodokoDraft, row: Int): KurodokoDraft =
        if (draft.rows <= 1) draft else draft.copy(cells = draft.cells.filterIndexed { i, _ -> i != row })

    fun removeCol(draft: KurodokoDraft, col: Int): KurodokoDraft =
        if (draft.cols <= 1) draft
        else draft.copy(cells = draft.cells.map { r -> r.filterIndexed { i, _ -> i != col } })

    data class Problem(val message: String, val r: Int, val c: Int)

    /** Port of kurodokoFormatProblems: the API rejects these, so they block saving. */
    fun formatProblemCells(draft: KurodokoDraft): List<Problem> = buildList {
        val cols = draft.cols
        draft.cells.forEachIndexed { r, row ->
            if (row.size != cols) add(Problem("Row ${r + 1} has ${row.size} cells, not $cols", r, 0))
            row.forEachIndexed { c, v -> if (v < BLANK) add(Problem("R${r + 1}C${c + 1}: $v is not a clue", r, c)) }
        }
    }

    fun formatProblems(draft: KurodokoDraft): List<String> = formatProblemCells(draft).map { it.message }

    /** Port of kurodokoWarnings: suspicious but saveable once overridden. */
    fun warningCells(draft: KurodokoDraft): List<Problem> = buildList {
        val most = draft.rows + draft.cols - 1
        var count = 0
        for (r in 0 until draft.rows) for (c in 0 until draft.cols) {
            val v = draft.cells[r][c]
            if (v <= BLANK) continue
            count++
            if (v == 1) add(Problem("R${r + 1}C${c + 1}: a 1 would be cut off from the other cells", r, c))
            if (v > most) add(Problem("R${r + 1}C${c + 1}: $v is more than the $most cells it can see", r, c))
        }
        if (count == 0) add(0, Problem("No clues", 0, 0))
    }

    /** Everything that turns a batch tile red: the format problems, then misread warnings. */
    fun problems(draft: KurodokoDraft): List<String> {
        if (draft.rows == 0 || draft.cols == 0) return listOf("No cells")
        return formatProblems(draft) + warningCells(draft).map { it.message }
    }

    /** Cells (row, col) to mark on the review board. */
    fun problemCells(draft: KurodokoDraft): Set<Pair<Int, Int>> =
        (formatProblemCells(draft) + warningCells(draft).filter { it.message != "No clues" }).map { it.r to it.c }.toSet()
}
