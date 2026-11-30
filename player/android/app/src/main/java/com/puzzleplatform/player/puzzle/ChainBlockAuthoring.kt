package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * The editable clue grid of a chain block being authored: cells[r][c] is a block size
 * clue (1+), [ChainBlockAuthoring.QUESTION] (-1) for '?', or [ChainBlockAuthoring.BLANK]
 * (0) for no clue. Always rectangular.
 */
data class ChainBlockDraft(val cells: List<List<Int>> = emptyList()) {
    val rows: Int get() = cells.size
    val cols: Int get() = cells.firstOrNull()?.size ?: 0

    fun cellAt(col: Int, row: Int): Int? = cells.getOrNull(row)?.getOrNull(col)
}

/**
 * Pure helpers for authoring a Chain Block question in the Admin screen, the analog of
 * frontend/src/components/ChainBlockEditor.tsx: select a cell, type its clue or set '?',
 * add or delete rows and columns. [formatProblems] ports chainBlockFormatProblems (the
 * API rejects them); [problems] adds the overridable misread warnings
 * (chainBlockWarnings).
 *
 * Kept free of Android/Compose types so it's unit-testable.
 */
object ChainBlockAuthoring {

    const val PUZZLE_TYPE = 51

    const val BLANK = 0
    const val QUESTION = ChainBlockEngine.QUESTION

    /** Read a canon `{ cells }` into a draft, padding ragged rows with blanks. */
    fun draftFromCanon(canon: JsonObject): ChainBlockDraft {
        val raw = (canon["cells"] as? JsonArray)?.map { rowEl ->
            (rowEl as? JsonArray)?.map { (it as? JsonPrimitive)?.content?.toIntOrNull() ?: BLANK } ?: emptyList()
        } ?: emptyList()
        val cols = raw.maxOfOrNull { it.size } ?: 0
        return ChainBlockDraft(raw.map { row -> row.map { if (it < QUESTION) BLANK else it } + List(cols - row.size) { BLANK } })
    }

    /** The canon `{ cells }` to POST. */
    fun canonFromDraft(draft: ChainBlockDraft): JsonObject = JsonObject(
        mapOf("cells" to JsonArray(draft.cells.map { row -> JsonArray(row.map { JsonPrimitive(it) }) }))
    )

    /** A throwaway puzzle carrying [draft] as its canon, for the review board (id keys its zoom). */
    fun previewPuzzle(draft: ChainBlockDraft): Puzzle = Puzzle(
        id = "admin-chain-block-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "chain-block",
        puzzleTypeJpLabel = "チェンブロ",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    /** Set the clue at (col, row): a positive number, [QUESTION], or null / anything else to clear. */
    fun setClue(draft: ChainBlockDraft, col: Int, row: Int, clue: Int?): ChainBlockDraft {
        if (draft.cellAt(col, row) == null) return draft
        val value = if (clue != null && (clue > 0 || clue == QUESTION)) clue else BLANK
        return draft.copy(cells = draft.cells.mapIndexed { r, line ->
            if (r != row) line else line.mapIndexed { c, old -> if (c == col) value else old }
        })
    }

    /** Parse a typed clue: "?" for a question mark, else digits; blank -> null (no clue). */
    fun parseClue(text: String): Int? =
        if (text.trim() == "?" || text.trim() == "？") QUESTION else text.filter { it.isDigit() }.take(3).toIntOrNull()

    fun addRow(draft: ChainBlockDraft, top: Boolean = false): ChainBlockDraft =
        draft.copy(cells = draft.cells.plusEdgeRow(top, draft.cols, BLANK))

    fun addCol(draft: ChainBlockDraft, left: Boolean = false): ChainBlockDraft =
        draft.copy(cells = draft.cells.plusEdgeCol(left, BLANK))

    /** Drop row [row] (a parser's phantom line). Keeps at least one row. */
    fun removeRow(draft: ChainBlockDraft, row: Int): ChainBlockDraft =
        if (draft.rows <= 1) draft else draft.copy(cells = draft.cells.filterIndexed { i, _ -> i != row })

    fun removeCol(draft: ChainBlockDraft, col: Int): ChainBlockDraft =
        if (draft.cols <= 1) draft
        else draft.copy(cells = draft.cells.map { r -> r.filterIndexed { i, _ -> i != col } })

    data class Problem(val message: String, val r: Int, val c: Int)

    /** Port of chainBlockFormatProblems: the API rejects these, so they block saving. */
    fun formatProblemCells(draft: ChainBlockDraft): List<Problem> = buildList {
        val cols = draft.cols
        draft.cells.forEachIndexed { r, row ->
            if (row.size != cols) add(Problem("Row ${r + 1} has ${row.size} cells, not $cols", r, 0))
            row.forEachIndexed { c, v -> if (v < QUESTION) add(Problem("R${r + 1}C${c + 1}: $v is not a clue", r, c)) }
        }
    }

    fun formatProblems(draft: ChainBlockDraft): List<String> = formatProblemCells(draft).map { it.message }

    /** Port of chainBlockWarnings: suspicious but saveable once overridden. */
    fun warningCells(draft: ChainBlockDraft): List<Problem> = buildList {
        var count = 0
        for (r in 0 until draft.rows) for (c in 0 until draft.cols) {
            val v = draft.cells[r][c]
            if (v == BLANK) continue
            count++
            if (v > draft.rows * draft.cols) add(Problem("R${r + 1}C${c + 1}: $v is bigger than the board", r, c))
            if ((draft.cellAt(c + 1, r) ?: BLANK) != BLANK) add(Problem("R${r + 1}C${c + 1} and R${r + 1}C${c + 2} are clues side by side", r, c))
            if ((draft.cellAt(c, r + 1) ?: BLANK) != BLANK) add(Problem("R${r + 1}C${c + 1} and R${r + 2}C${c + 1} are clues side by side", r, c))
        }
        if (count == 0) add(0, Problem("No clues", 0, 0))
    }

    /** Everything that turns a batch tile red: the format problems, then misread warnings. */
    fun problems(draft: ChainBlockDraft): List<String> {
        if (draft.rows == 0 || draft.cols == 0) return listOf("No cells")
        return formatProblems(draft) + warningCells(draft).map { it.message }
    }

    /** Cells (row, col) to mark on the review board. */
    fun problemCells(draft: ChainBlockDraft): Set<Pair<Int, Int>> =
        (formatProblemCells(draft) + warningCells(draft).filter { it.message != "No clues" }).map { it.r to it.c }.toSet()
}
