package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.KinkonkanEngine.Board
import com.puzzleplatform.player.puzzle.KinkonkanEngine.Side
import com.puzzleplatform.player.puzzle.KinkonkanEngine.Slot
import kotlinx.serialization.json.JsonObject

/**
 * Pure helpers for authoring a Kinkonkan question in the Admin screen, the analog of
 * frontend/src/components/KinkonkanEditor.tsx. The draft is the [KinkonkanEngine.Board]; its
 * walls edit through [CountryRoadAuthoring], and a clue is the text typed beside the border.
 *
 * Kept free of Android/Compose types so it's unit-testable.
 */
object KinkonkanAuthoring {

    const val PUZZLE_TYPE = 78

    /** The canon's board with the walls and the opposite clue lists made to fit each other. */
    fun draftFromCanon(canon: JsonObject): Board {
        val b = KinkonkanEngine.boardFromCanon(canon)
        fun fit(side: List<String>, n: Int) = List(n) { side.getOrNull(it) ?: "" }
        return Board(
            h = List(maxOf(b.rows - 1, 0)) { r -> List(b.cols) { c -> b.h.getOrNull(r)?.getOrNull(c) ?: 0 } },
            v = List(b.rows) { r -> List(maxOf(b.cols - 1, 0)) { c -> b.v.getOrNull(r)?.getOrNull(c) ?: 0 } },
            top = b.top, right = fit(b.right, b.rows), bottom = fit(b.bottom, b.cols), left = b.left,
        )
    }

    fun canonFromDraft(draft: Board): JsonObject = KinkonkanEngine.canonOf(draft)

    /** A throwaway puzzle carrying [draft] as its canon, for the review board (id keys its zoom). */
    fun previewPuzzle(draft: Board): Puzzle = Puzzle(
        id = "admin-kinkonkan-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "kinkonkan",
        puzzleTypeJpLabel = "キンコンカン",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    /** What the admin typed for a clue, as it is stored: no spaces, capitals, three characters. */
    fun cleanClue(text: String): String = text.filterNot { it.isWhitespace() }.uppercase().take(3)

    fun setClue(draft: Board, slot: Slot, text: String): Board {
        val side = draft.side(slot.side).mapIndexed { i, old -> if (i == slot.index) cleanClue(text) else old }
        return when (slot.side) {
            Side.TOP -> draft.copy(top = side)
            Side.RIGHT -> draft.copy(right = side)
            Side.BOTTOM -> draft.copy(bottom = side)
            Side.LEFT -> draft.copy(left = side)
        }
    }

    private fun Board.withWalls(walls: CountryRoadEngine.Board) = copy(h = walls.h, v = walls.v)

    fun toggleWall(draft: Board, key: String): Board = draft.withWalls(CountryRoadAuthoring.toggleWall(draft.walls, key))

    private fun List<String>.grown(atStart: Boolean) = if (atStart) listOf("") + this else this + ""

    private fun List<String>.shrunk(atStart: Boolean) = if (atStart) drop(1) else dropLast(1)

    /** Add a row at the top or bottom, walled off from the old cells. The clues stay on the border. */
    fun addRow(draft: Board, top: Boolean = false): Board =
        draft.withWalls(CountryRoadAuthoring.addRow(draft.walls, top)).copy(left = draft.left.grown(top), right = draft.right.grown(top))

    fun addCol(draft: Board, left: Boolean = false): Board =
        draft.withWalls(CountryRoadAuthoring.addCol(draft.walls, left)).copy(top = draft.top.grown(left), bottom = draft.bottom.grown(left))

    /** Drop the top or bottom row with its walls and side clues. Keeps at least two rows. */
    fun removeEdgeRow(draft: Board, top: Boolean): Board = if (draft.rows <= 2) draft else
        draft.withWalls(CountryRoadAuthoring.removeEdgeRow(draft.walls, top)).copy(left = draft.left.shrunk(top), right = draft.right.shrunk(top))

    fun removeEdgeCol(draft: Board, left: Boolean): Board = if (draft.cols <= 2) draft else
        draft.withWalls(CountryRoadAuthoring.removeEdgeCol(draft.walls, left)).copy(top = draft.top.shrunk(left), bottom = draft.bottom.shrunk(left))

    /** A problem and what to frame on the board: (row, col) cells and clue slots. */
    data class Problem(val message: String, val cells: List<Pair<Int, Int>> = emptyList(), val slots: List<Slot> = emptyList())

    private fun place(slot: Slot) = when (slot.side) {
        Side.TOP -> "above column"
        Side.RIGHT -> "right of row"
        Side.BOTTOM -> "below column"
        Side.LEFT -> "left of row"
    } + " ${slot.index + 1}"

    /** Port of kinkonkanFormatProblems: the API rejects these, so they block saving. */
    fun formatProblemList(draft: Board): List<Problem> {
        if (draft.rows == 0 || draft.cols == 0 || draft.right.size != draft.rows || draft.bottom.size != draft.cols) {
            return listOf(Problem("Clues on opposite sides differ in length"))
        }
        return buildList {
            for (p in CountryRoadAuthoring.formatProblemCells(draft.walls)) add(Problem(p.message, cells = listOf(p.r to p.c)))
            for (side in Side.entries) draft.side(side).forEachIndexed { i, text ->
                val slot = Slot(side, i)
                if (text != "" && KinkonkanEngine.parseClue(text) == null) {
                    add(Problem("\"$text\" ${place(slot)} isn't a letter and a number", slots = listOf(slot)))
                }
            }
            for ((letter, clues) in KinkonkanEngine.cluesOf(draft).groupBy { it.letter }.toSortedMap()) {
                val slots = clues.map { it.slot }
                if (clues.size != 2) {
                    val times = if (clues.size == 1) "once" else "${clues.size} times"
                    add(Problem("Letter $letter appears $times, not twice", slots = slots))
                } else if (clues[0].count != clues[1].count) {
                    add(Problem("Letter $letter has two numbers, ${clues[0].count} and ${clues[1].count}", slots = slots))
                }
            }
        }
    }

    fun formatProblems(draft: Board): List<String> = formatProblemList(draft).map { it.message }

    /** Port of kinkonkanWarnings: misreads an admin may override. */
    fun warnings(draft: Board): List<String> = buildList {
        val letters = KinkonkanEngine.cluesOf(draft).map { it.letter }.toSet()
        if (letters.isEmpty()) add("No clues")
        else {
            val skipped = ('A'..letters.max()).filter { it !in letters }
            if (skipped.isNotEmpty()) add("No clue uses ${skipped.joinToString(", ")}")
        }
        if (CountryRoadEngine.rooms(draft.walls).second <= 1) add("Only one room")
    }

    /** Everything that turns a batch tile red: the format problems, then misread warnings. */
    fun problems(draft: Board): List<String> {
        if (draft.rows < 2 || draft.cols < 2) return listOf("No grid")
        return formatProblems(draft).ifEmpty { warnings(draft) }
    }
}
