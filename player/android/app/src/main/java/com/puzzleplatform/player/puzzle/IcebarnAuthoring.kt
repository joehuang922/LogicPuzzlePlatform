package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.IcebarnEngine.Board
import com.puzzleplatform.player.puzzle.IcebarnEngine.Opening
import com.puzzleplatform.player.puzzle.IcebarnEngine.Side
import kotlinx.serialization.json.JsonObject

/**
 * Pure helpers for authoring an Icebarn question in the Admin screen, the analog of
 * frontend/src/components/IcebarnEditor.tsx. The draft is the engine's own [Board].
 *
 * Kept free of Android/Compose types so it's unit-testable.
 */
object IcebarnAuthoring {

    const val PUZZLE_TYPE = 79

    /** A problem and the cell it's at, if it's at one. */
    data class Problem(val message: String, val cell: Pair<Int, Int>? = null)

    /** The canon's board with every grid made exactly the cells' size. */
    fun draftFromCanon(canon: JsonObject): Board {
        val b = IcebarnEngine.boardFromCanon(canon)
        fun fit(g: List<List<Int>>, rows: Int, cols: Int, top: Int) =
            List(maxOf(rows, 0)) { r -> List(maxOf(cols, 0)) { c -> g.getOrNull(r)?.getOrNull(c)?.takeIf { it in 0..top } ?: 0 } }
        return b.copy(
            cells = fit(b.cells, b.rows, b.cols, 1),
            h = fit(b.h, b.rows, b.cols - 1, 2),
            v = fit(b.v, b.rows - 1, b.cols, 2),
        )
    }

    fun canonFromDraft(draft: Board): JsonObject = IcebarnEngine.canonOf(draft)

    /** A throwaway puzzle carrying [draft] as its canon, for the review board (id keys its zoom). */
    fun previewPuzzle(draft: Board): Puzzle = Puzzle(
        id = "admin-icebarn-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "icebarn",
        puzzleTypeJpLabel = "アイスバーン",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    private fun cycle(grid: List<List<Int>>, r: Int, c: Int, states: Int) = grid.mapIndexed { i, row ->
        if (i != r) row else row.mapIndexed { j, x -> if (j == c) (x + 1) % states else x }
    }

    fun toggleIce(draft: Board, r: Int, c: Int): Board = draft.copy(cells = cycle(draft.cells, r, c, 2))

    /** Cycle the arrow on a segment ("h:r,c" / "v:r,c"): none -> right / down -> left / up -> none. */
    fun cycleArrow(draft: Board, key: String): Board {
        val (r, c) = key.drop(2).split(",").mapNotNull { it.toIntOrNull() }.takeIf { it.size == 2 } ?: return draft
        return if (key.startsWith("h:")) draft.copy(h = cycle(draft.h, r, c, 3)) else draft.copy(v = cycle(draft.v, r, c, 3))
    }

    /** The border place nearest to fractional cell coordinates, or null if none is close. */
    fun openingAt(x: Float, y: Float, rows: Int, cols: Int): Opening? {
        class Near(val side: Side, val far: Float, val along: Float, val size: Int)
        return listOf(
            Near(Side.TOP, kotlin.math.abs(y), x, cols),
            Near(Side.RIGHT, kotlin.math.abs(cols - x), y, rows),
            Near(Side.BOTTOM, kotlin.math.abs(rows - y), x, cols),
            Near(Side.LEFT, kotlin.math.abs(x), y, rows),
        ).filter { it.far <= 1.1f && it.along >= 0 && it.along < it.size }
            .minByOrNull { it.far }?.let { Opening(it.side, it.along.toInt()) }
    }

    /** Both tags with the index on two of the sides changed. */
    private fun Board.moveTags(vararg sides: Side, to: (Int) -> Int): Board {
        fun move(o: Opening) = if (o.side in sides) o.copy(index = to(o.index)) else o
        return copy(entry = move(entry), out = move(out))
    }

    fun addRow(draft: Board, top: Boolean = false): Board {
        fun more(g: List<List<Int>>, width: Int) = List(width) { 0 }.let { if (top) listOf(it) + g else g + listOf(it) }
        return draft.copy(cells = more(draft.cells, draft.cols), h = more(draft.h, draft.cols - 1), v = more(draft.v, draft.cols))
            .moveTags(Side.LEFT, Side.RIGHT) { if (top) it + 1 else it }
    }

    fun addCol(draft: Board, left: Boolean = false): Board {
        fun more(g: List<List<Int>>) = g.map { if (left) listOf(0) + it else it + 0 }
        return draft.copy(cells = more(draft.cells), h = more(draft.h), v = more(draft.v))
            .moveTags(Side.TOP, Side.BOTTOM) { if (left) it + 1 else it }
    }

    /** A tag on the removed row moves to the one that is the edge now. */
    fun removeEdgeRow(draft: Board, top: Boolean): Board {
        if (draft.rows <= 2) return draft
        fun less(g: List<List<Int>>) = if (top) g.drop(1) else g.dropLast(1)
        return draft.copy(cells = less(draft.cells), h = less(draft.h), v = less(draft.v))
            .moveTags(Side.LEFT, Side.RIGHT) { (if (top) it - 1 else it).coerceIn(0, draft.rows - 2) }
    }

    fun removeEdgeCol(draft: Board, left: Boolean): Board {
        if (draft.cols <= 2) return draft
        fun less(g: List<List<Int>>) = g.map { if (left) it.drop(1) else it.dropLast(1) }
        return draft.copy(cells = less(draft.cells), h = less(draft.h), v = less(draft.v))
            .moveTags(Side.TOP, Side.BOTTOM) { (if (left) it - 1 else it).coerceIn(0, draft.cols - 2) }
    }

    /** Port of icebarnFormatProblems, less the sizes a draft can't get wrong; they block saving. */
    fun formatProblemCells(draft: Board): List<Problem> = buildList {
        for ((name, o) in listOf("IN" to draft.entry, "OUT" to draft.out)) {
            val places = if (o.side == Side.TOP || o.side == Side.BOTTOM) draft.cols else draft.rows
            if (o.index !in 0 until places) add(Problem("$name is off the board"))
        }
        if (draft.entry == draft.out) add(Problem("IN and OUT are at the same place", draft.entry.cell(draft.rows, draft.cols)))
    }

    fun formatProblems(draft: Board): List<String> = formatProblemCells(draft).map { it.message }

    /** Port of icebarnWarnings: misreads an admin may override. */
    fun warningCells(draft: Board): List<Problem> = buildList {
        if (draft.cells.none { IcebarnEngine.ICE in it }) add(Problem("No ice"))
        if (draft.arrowKeys.isEmpty()) add(Problem("No arrows"))
        for ((into, cell) in IcebarnEngine.clashes(draft)) {
            add(Problem("Two arrows point ${if (into) "into" else "out of"} R${cell.first + 1}C${cell.second + 1}", cell))
        }
    }

    /** Everything that turns a batch tile red: the format problems, then misread warnings. */
    fun problems(draft: Board): List<String> {
        if (draft.rows < 2 || draft.cols < 2) return listOf("No grid")
        return formatProblems(draft).ifEmpty { warningCells(draft).map { it.message } }
    }
}
