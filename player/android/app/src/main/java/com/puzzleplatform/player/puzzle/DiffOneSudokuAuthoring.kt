package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.DiffOneSudokuEngine.SIZE
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * A diff-1 sudoku being reviewed in the Admin screen: the givens as "col,row" -> digit
 * (the map the player board renders, so every cell stays editable on an all-zero preview
 * canon) and the double lines, right 9x8 and down 8x9 (1 line, 0 none).
 */
data class DiffOneSudokuDraft(
    val givens: Map<String, Int> = emptyMap(),
    val right: List<List<Int>> = List(SIZE) { List(SIZE - 1) { 0 } },
    val down: List<List<Int>> = List(SIZE - 1) { List(SIZE) { 0 } },
)

/**
 * Pure mapping and checks for authoring diff-1 sudoku (type 67), the Android analog of
 * the web DiffOneSudokuEditor. The board is always 9x9, so there are no format problems,
 * only overridable misread warnings: no givens, givens that repeat in a row, column or
 * box, and given pairs that break their edge (a double line between non-consecutive
 * givens, consecutive givens without one).
 */
object DiffOneSudokuAuthoring {
    const val PUZZLE_TYPE = 67

    /** A tap this close to an interior edge (fraction of a cell) toggles its double line. */
    const val EDGE_REACH = 0.25f

    fun draftFromCanon(canon: JsonObject): DiffOneSudokuDraft {
        val hints = UnequalSudokuEngine.parseGrid(canon["hints"], SIZE, SIZE)
        val lines = DiffOneSudokuEngine.parseLines(canon)
        val givens = buildMap {
            for (r in 0 until SIZE) for (c in 0 until SIZE) {
                if (hints[r][c] in 1..9) put("$c,$r", hints[r][c])
            }
        }
        return DiffOneSudokuDraft(givens, lines.right.map { it.toList() }, lines.down.map { it.toList() })
    }

    fun canonFromDraft(draft: DiffOneSudokuDraft): JsonObject = JsonObject(
        mapOf(
            "hints" to grid(List(SIZE) { r -> List(SIZE) { c -> draft.givens["$c,$r"]?.takeIf { it in 1..9 } ?: 0 } }),
            "right" to grid(draft.right),
            "down" to grid(draft.down),
        ),
    )

    /** The board to review on: the draft's double lines with all-zero hints, so no cell is locked. */
    fun previewPuzzle(draft: DiffOneSudokuDraft): Puzzle = Puzzle(
        id = "admin-diff-1-sudoku-draft",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "diff-1-sudoku",
        puzzleTypeJpLabel = "一差ナンプレ",
        difficulty = 1,
        width = SIZE,
        height = SIZE,
        canonRepr = canonFromDraft(draft.copy(givens = emptyMap())),
    )

    /**
     * The interior edge a tap at fractional board position ([col], [row]) is within
     * [EDGE_REACH] of (the nearest one), or null for a tap on a cell's middle.
     */
    fun edgeAt(col: Float, row: Float): Gap? {
        val c = col.toInt()
        val r = row.toInt()
        if (col < 0 || row < 0 || c >= SIZE || r >= SIZE) return null
        val fx = col - c
        val fy = row - r
        val sides = buildList {
            if (c > 0) add(fx to Gap(true, r, c - 1))
            if (c < SIZE - 1) add(1 - fx to Gap(true, r, c))
            if (r > 0) add(fy to Gap(false, r - 1, c))
            if (r < SIZE - 1) add(1 - fy to Gap(false, r, c))
        }
        val nearest = sides.minByOrNull { it.first } ?: return null
        return if (nearest.first <= EDGE_REACH) nearest.second else null
    }

    /** Toggle an edge's double line. */
    fun toggleLine(draft: DiffOneSudokuDraft, gap: Gap): DiffOneSudokuDraft {
        fun toggled(rows: List<List<Int>>) = rows.mapIndexed { r, row ->
            if (r != gap.row) row else row.mapIndexed { c, v -> if (c == gap.col) 1 - v else v }
        }
        return if (gap.horizontal) draft.copy(right = toggled(draft.right)) else draft.copy(down = toggled(draft.down))
    }

    /** Set (1-9) or clear (null) the given at "col,row". */
    fun setGiven(draft: DiffOneSudokuDraft, cell: String, digit: Int?): DiffOneSudokuDraft =
        draft.copy(givens = if (digit != null && digit in 1..9) draft.givens + (cell to digit) else draft.givens - cell)

    /** No format problems: every edit keeps a 9x9 canon. */
    fun formatProblems(@Suppress("UNUSED_PARAMETER") draft: DiffOneSudokuDraft): List<String> = emptyList()

    /** Overridable misread warnings: the list that turns a batch tile red. */
    fun problems(draft: DiffOneSudokuDraft): List<String> {
        val puzzle = previewPuzzle(draft)
        val repeats = SudokuEngine.findConflicts(puzzle, draft.givens)
        val broken = DiffOneSudokuEngine.findBrokenLines(puzzle, draft.givens)
        return buildList {
            addAll(formatProblems(draft))
            if (draft.givens.isEmpty()) add("No givens.")
            if (repeats.isNotEmpty()) add("${repeats.size} givens repeat a digit in a row, column or box (red on the board).")
            if (broken.isNotEmpty()) {
                add("${broken.size} neighbouring givens break their edge: a double line between digits that aren't consecutive, or consecutive digits without one (red on the board).")
            }
        }
    }

    private fun grid(rows: List<List<Int>>): JsonArray =
        JsonArray(rows.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })
}
