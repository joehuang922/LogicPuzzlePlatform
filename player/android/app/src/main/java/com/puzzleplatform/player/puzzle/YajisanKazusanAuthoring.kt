package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.YajilinEngine.Dir

/**
 * Authoring a Yajisan-Kazusan question in the Admin screen, the analog of
 * frontend/src/components/YajisanKazusanEditor.tsx. The canon is Yajilin's, so the draft and
 * its edits are [YajilinDraft] and [YajilinAuthoring]; only the problems differ, as a clue
 * too big for its line is part of this puzzle (its cell is shaded).
 *
 * A draft is always rectangular, which is the one thing the API rejects
 * (yajisanKazusanFormatProblems), so there are no format problems to list.
 */
object YajisanKazusanAuthoring {

    const val PUZZLE_TYPE = 75

    /** A throwaway puzzle carrying [draft] as its canon, for the review board (id keys its zoom). */
    fun previewPuzzle(draft: YajilinDraft): Puzzle = Puzzle(
        id = "admin-yajisan-kazusan-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "yajisan-kazusan",
        puzzleTypeJpLabel = "やじさんかずさん",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = YajilinAuthoring.canonFromDraft(draft),
    )

    data class Problem(val message: String, val r: Int, val c: Int)

    /** Port of yajisanKazusanWarnings: suspicious but saveable once overridden. */
    fun warningCells(draft: YajilinDraft): List<Problem> = buildList {
        val longest = maxOf(draft.rows, draft.cols)
        for (r in 0 until draft.rows) for (c in 0 until draft.cols) {
            val clue = draft.cells[r][c] ?: continue
            val name = "R${r + 1}C${c + 1}: ${clue.num}${YajilinAuthoring.arrow(clue.dir)}"
            val offBoard = when (clue.dir) {
                Dir.UP -> r == 0
                Dir.DOWN -> r == draft.rows - 1
                Dir.LEFT -> c == 0
                Dir.RIGHT -> c == draft.cols - 1
            }
            if (offBoard) add(Problem("$name points off the board", r, c))
            else if (clue.num >= longest) add(Problem("$name is too big for any line of the board", r, c))
        }
    }

    /** Everything that turns a batch tile red. */
    fun problems(draft: YajilinDraft): List<String> = when {
        draft.rows == 0 || draft.cols == 0 -> listOf("No cells")
        draft.cells.all { row -> row.all { it == null } } -> listOf("No clues")
        else -> warningCells(draft).map { it.message }
    }

    /** Cells (row, col) to mark on the review board. */
    fun problemCells(draft: YajilinDraft): Set<Pair<Int, Int>> = warningCells(draft).map { it.r to it.c }.toSet()
}
