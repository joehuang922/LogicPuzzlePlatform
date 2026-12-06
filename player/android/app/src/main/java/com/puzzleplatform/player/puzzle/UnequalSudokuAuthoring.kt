package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * An unequal sudoku being reviewed in the Admin screen: the board's shape (N x N, with
 * boxes or none), the givens as "col,row" -> digit (the map the player board renders, so
 * every cell stays editable on an all-zero preview canon) and the signs, right N x N-1
 * and down N-1 x N (0 none, 1 this cell smaller, 2 this cell larger).
 */
data class UnequalSudokuDraft(
    val dims: SudokuEngine.Dims = SudokuEngine.Dims(),
    val givens: Map<String, Int> = emptyMap(),
    val right: List<List<Int>> = List(dims.size) { List(dims.size - 1) { 0 } },
    val down: List<List<Int>> = List(dims.size - 1) { List(dims.size) { 0 } },
) {
    /** N, the board's side. */
    val size: Int get() = dims.size
}

/**
 * Pure mapping and checks for authoring unequal sudoku (type 29), the Android analog of
 * the web UnequalSudokuEditor. The board is N x N (the 9x9, or a mini read from the
 * photo) with boxes that tile it or none, and every edit keeps it so: there are no
 * format problems, only overridable misread warnings (givens that repeat or break a
 * sign, gaps with no sign).
 */
object UnequalSudokuAuthoring {
    const val PUZZLE_TYPE = 29

    fun draftFromCanon(canon: JsonObject): UnequalSudokuDraft {
        val parsed = SudokuEngine.dims(canon)
        val n = parsed.size.coerceIn(UnequalSudokuEngine.MIN_SIZE, UnequalSudokuEngine.SIZE)
        // Boxes that don't tile the board (a hand-edited canon) fall back to none.
        val dims = if (n == parsed.size) parsed else SudokuEngine.Dims.boxless(n)
        val hints = UnequalSudokuEngine.parseGrid(canon["hints"], n, n)
        val right = UnequalSudokuEngine.parseGrid(canon["right"], n, n - 1)
        val down = UnequalSudokuEngine.parseGrid(canon["down"], n - 1, n)
        val givens = buildMap {
            for (r in 0 until n) for (c in 0 until n) {
                if (hints[r][c] in 1..n) put("$c,$r", hints[r][c])
            }
        }
        return UnequalSudokuDraft(
            dims = dims,
            givens = givens,
            right = right.map { row -> row.map { if (it in 0..2) it else 0 } },
            down = down.map { row -> row.map { if (it in 0..2) it else 0 } },
        )
    }

    fun canonFromDraft(draft: UnequalSudokuDraft): JsonObject {
        val n = draft.size
        return JsonObject(
            shapeFields(draft.dims) + mapOf(
                "hints" to grid(List(n) { r -> List(n) { c -> draft.givens["$c,$r"]?.takeIf { it in 1..n } ?: 0 } }),
                "right" to grid(draft.right),
                "down" to grid(draft.down),
            ),
        )
    }

    /** The canon's shape fields: none for the default 9x9, `boxes: false`, or the box size. */
    private fun shapeFields(dims: SudokuEngine.Dims): Map<String, JsonPrimitive> = when {
        !dims.boxes -> mapOf("boxes" to JsonPrimitive(false))
        dims == SudokuEngine.Dims() -> emptyMap()
        else -> mapOf("room_width" to JsonPrimitive(dims.roomWidth), "room_height" to JsonPrimitive(dims.roomHeight))
    }

    /**
     * The box layouts an N x N board can take, as Dims: none first, then each
     * width x height (both at least 2) that tiles it, wider first (6: 3x2, 2x3).
     */
    fun boxOptions(size: Int): List<SudokuEngine.Dims> = buildList {
        add(SudokuEngine.Dims.boxless(size))
        for (w in size - 1 downTo 2) {
            if (size % w == 0 && size / w >= 2) add(SudokuEngine.Dims(w, size / w))
        }
    }

    /** The draft with another box layout of the same size; givens and signs are kept. */
    fun setBoxes(draft: UnequalSudokuDraft, dims: SudokuEngine.Dims): UnequalSudokuDraft =
        if (dims.size == draft.size) draft.copy(dims = dims) else draft

    /** The board to review on: the draft's signs with all-zero hints, so no cell is locked. */
    fun previewPuzzle(draft: UnequalSudokuDraft): Puzzle = Puzzle(
        id = "admin-unequal-sudoku-draft",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "unequal-sudoku",
        puzzleTypeJpLabel = "不等号ナンプレ",
        difficulty = 1,
        width = draft.size,
        height = draft.size,
        canonRepr = canonFromDraft(draft.copy(givens = emptyMap())),
    )

    /** Cycle a gap's sign: none -> < (∧) -> > (∨) -> none. */
    fun cycleSign(draft: UnequalSudokuDraft, gap: Gap): UnequalSudokuDraft {
        fun cycled(rows: List<List<Int>>) = rows.mapIndexed { r, row ->
            if (r != gap.row) row else row.mapIndexed { c, v -> if (c == gap.col) (v + 1) % 3 else v }
        }
        return if (gap.horizontal) draft.copy(right = cycled(draft.right)) else draft.copy(down = cycled(draft.down))
    }

    /** Set (1-N) or clear (null) the given at "col,row". */
    fun setGiven(draft: UnequalSudokuDraft, cell: String, digit: Int?): UnequalSudokuDraft =
        draft.copy(givens = if (digit != null && digit in 1..draft.size) draft.givens + (cell to digit) else draft.givens - cell)

    /** Overridable misread warnings: the list that turns a batch tile red. */
    fun problems(draft: UnequalSudokuDraft): List<String> {
        val puzzle = previewPuzzle(draft)
        val repeats = SudokuEngine.findConflicts(puzzle, draft.givens)
        val broken = UnequalSudokuEngine.findBrokenSigns(puzzle, draft.givens)
        val blank = draft.right.sumOf { row -> row.count { it == 0 } } + draft.down.sumOf { row -> row.count { it == 0 } }
        return buildList {
            if (repeats.isNotEmpty()) {
                val where = if (draft.dims.boxes) "a row, column or box" else "a row or column"
                add("${repeats.size} givens repeat a digit in $where (red on the board).")
            }
            if (broken.isNotEmpty()) {
                add("${broken.size} signs are broken by the givens (red on the board).")
            }
            if (blank > 0) {
                add("$blank gaps have no sign; a printed board has one in every gap.")
            }
        }
    }

    private fun grid(rows: List<List<Int>>): JsonArray =
        JsonArray(rows.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })
}
