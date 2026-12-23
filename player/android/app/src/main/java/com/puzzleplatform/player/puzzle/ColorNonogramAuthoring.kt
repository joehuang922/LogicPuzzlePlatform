package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.ColorNonogramEngine.Board
import com.puzzleplatform.player.puzzle.ColorNonogramEngine.INKS
import com.puzzleplatform.player.puzzle.ColorNonogramEngine.MAX_COLORS
import com.puzzleplatform.player.puzzle.ColorNonogramEngine.Run
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * Pure helpers for reviewing a Color Nonogram in the Admin screen, the analog of
 * frontend/src/components/ColorNonogramEditor.tsx. The draft is the engine's own [Board].
 * [formatProblems] ports colorNonogramFormatProblems (and the API's checks) and blocks
 * saving; [problems] adds the warnings an admin may override.
 */
object ColorNonogramAuthoring {

    const val PUZZLE_TYPE = 71

    fun draftFromCanon(canon: JsonObject): Board = ColorNonogramEngine.parseBoard(canon)

    fun canonFromDraft(draft: Board): JsonObject {
        fun lines(clues: List<List<Run>>) = JsonArray(
            clues.map { clue ->
                JsonArray(clue.map { JsonObject(mapOf("count" to JsonPrimitive(it.count), "color" to JsonPrimitive(it.color))) })
            },
        )
        return JsonObject(
            mapOf(
                "palette" to JsonArray(draft.palette.map { JsonPrimitive(it) }),
                "rowClues" to lines(draft.rowClues),
                "colClues" to lines(draft.colClues),
            ),
        )
    }

    /** A throwaway puzzle for the review board; its id changes with the draft. */
    fun previewPuzzle(draft: Board): Puzzle = Puzzle(
        id = "admin-color-nonogram-draft-${draft.hashCode()}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "color-nonogram",
        puzzleTypeJpLabel = "カラーロジック",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    /** Cells a clue needs: its runs, plus a gap between neighbours of one color. */
    fun minLength(clue: List<Run>): Int = clue.sumOf { it.count } + clue.zipWithNext().count { (a, b) -> a.color == b.color }

    /** Cells of each palette color, in palette order. */
    fun colorTotals(clues: List<List<Run>>, colors: Int): List<Int> =
        (1..colors).map { color -> clues.sumOf { clue -> clue.sumOf { if (it.color == color) it.count else 0 } } }

    fun formatProblems(draft: Board): List<String> = buildList {
        val palette = draft.palette
        if (palette.isEmpty()) add("The palette has no colors.")
        if (palette.size > MAX_COLORS) add("The palette has more than $MAX_COLORS colors.")
        if (palette.distinct().size != palette.size) add("The palette lists a color twice.")
        for (name in palette) if (INKS.none { it.name == name }) add("\"$name\" isn't a palette color.")
        if (draft.rows == 0 || draft.cols == 0) add("The board has no rows or no columns.")
        fun line(clue: List<Run>, label: String, length: Int) {
            if (clue.any { it.count < 1 }) add("$label has a run shorter than 1.")
            if (clue.any { it.color !in 1..palette.size }) add("$label uses a color that isn't in the palette.")
            val need = minLength(clue)
            if (need > length) add("$label needs $need cells but has $length.")
        }
        draft.rowClues.forEachIndexed { r, clue -> line(clue, "Row ${r + 1}", draft.cols) }
        draft.colClues.forEachIndexed { c, clue -> line(clue, "Column ${c + 1}", draft.rows) }
        val inRows = colorTotals(draft.rowClues, palette.size)
        val inCols = colorTotals(draft.colClues, palette.size)
        palette.forEachIndexed { i, name ->
            if (inRows[i] != inCols[i]) add("The rows have ${inRows[i]} $name cells but the columns have ${inCols[i]}.")
        }
    }

    /** Port of colorNonogramWarnings: likely slips an admin may override. */
    fun warnings(draft: Board): List<String> = buildList {
        if ((draft.rowClues + draft.colClues).all { it.isEmpty() }) add("No clues.")
        else draft.palette.forEachIndexed { i, name -> if (!colorInUse(draft, i + 1)) add("No clue uses $name.") }
    }

    fun problems(draft: Board): List<String> = formatProblems(draft) + warnings(draft)

    // --- clue text -------------------------------------------------------------------------

    /** "3b 1k 8b". */
    fun formatClue(clue: List<Run>, draft: Board): String = clue.joinToString(" ") { "${it.count}${draft.ink(it.color).letter}" }

    private val TOKEN = Regex("(\\d{1,3})([a-z])")

    /**
     * Read clue text against [palette], which grows by any color it lacks: the clue and the
     * palette, or null when the text isn't a clue. Empty or "0" is a line with nothing to
     * paint. A period separates runs too, being handy on a phone's keyboard.
     */
    fun parseClueText(text: String, palette: List<String>): Pair<List<Run>, List<String>>? {
        val parts = text.lowercase().replace(Regex("(\\d)\\s+(?=[a-z])"), "$1").split(Regex("[\\s,.]+")).filter { it.isNotEmpty() }
        if (parts == listOf("0")) return emptyList<Run>() to palette
        val next = palette.toMutableList()
        val clue = parts.map { part ->
            val (count, letter) = TOKEN.matchEntire(part)?.destructured ?: return null
            val ink = INKS.find { it.letter == letter[0] } ?: return null
            if (count.toInt() < 1) return null
            if (ink.name !in next) next += ink.name
            Run(count.toInt(), next.indexOf(ink.name) + 1)
        }
        return if (next.size > MAX_COLORS) null else clue to next
    }

    // --- edits -----------------------------------------------------------------------------

    /** Set a row's ([isRow]) or column's clue from text; text that isn't a clue changes nothing. */
    fun setClue(draft: Board, isRow: Boolean, index: Int, text: String): Board {
        val (clue, palette) = parseClueText(text, draft.palette) ?: return draft
        fun swap(lines: List<List<Run>>) = lines.mapIndexed { i, old -> if (i == index) clue else old }
        return if (isRow) draft.copy(palette = palette, rowClues = swap(draft.rowClues))
        else draft.copy(palette = palette, colClues = swap(draft.colClues))
    }

    /** Add a blank row or column, at the start (top / left) or the end. */
    fun addLine(draft: Board, isRow: Boolean, atStart: Boolean): Board {
        fun grow(lines: List<List<Run>>) = if (atStart) listOf(emptyList<Run>()) + lines else lines + listOf(emptyList())
        return if (isRow) draft.copy(rowClues = grow(draft.rowClues)) else draft.copy(colClues = grow(draft.colClues))
    }

    /** Drop a row or column; the last one stays. */
    fun removeLine(draft: Board, isRow: Boolean, index: Int): Board {
        fun cut(lines: List<List<Run>>) = if (lines.size <= 1) lines else lines.filterIndexed { i, _ -> i != index }
        return if (isRow) draft.copy(rowClues = cut(draft.rowClues)) else draft.copy(colClues = cut(draft.colClues))
    }

    fun colorInUse(draft: Board, color: Int): Boolean = (draft.rowClues + draft.colClues).any { clue -> clue.any { it.color == color } }

    /** Drop an unused color; later ones move up. A color in use, or the last one, stays. */
    fun removeColor(draft: Board, color: Int): Board {
        if (colorInUse(draft, color) || draft.palette.size <= 1) return draft
        fun shift(lines: List<List<Run>>) = lines.map { clue -> clue.map { if (it.color > color) it.copy(color = it.color - 1) else it } }
        return Board(draft.palette.filterIndexed { i, _ -> i != color - 1 }, shift(draft.rowClues), shift(draft.colClues))
    }

    /** Turn color [color] into [name], for a misnamed ink; a color already named so trades names with it. */
    fun renameColor(draft: Board, color: Int, name: String): Board {
        val old = draft.palette[color - 1]
        return draft.copy(palette = draft.palette.mapIndexed { i, n -> if (i == color - 1) name else if (n == name) old else n })
    }
}
