package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * A calc sudoku being reviewed in the Admin screen: the board's shape (N x N, with
 * boxes or none), the givens as "col,row" -> digit (the map the player board renders, so
 * every cell stays editable on an all-zero preview canon), the signs (right N x N-1,
 * down N-1 x N: 0 none, 1 this cell smaller, 2 larger) and the numbers in the same gaps
 * (0 none, > 0 sum, < 0 difference).
 */
data class CalcSudokuDraft(
    val dims: SudokuEngine.Dims = SudokuEngine.Dims(),
    val givens: Map<String, Int> = emptyMap(),
    val right: List<List<Int>> = List(dims.size) { List(dims.size - 1) { 0 } },
    val down: List<List<Int>> = List(dims.size - 1) { List(dims.size) { 0 } },
    val rightNum: List<List<Int>> = List(dims.size) { List(dims.size - 1) { 0 } },
    val downNum: List<List<Int>> = List(dims.size - 1) { List(dims.size) { 0 } },
) {
    /** N, the board's side. */
    val size: Int get() = dims.size
}

/**
 * Pure mapping and checks for authoring calc sudoku (type 66), the Android analog of the
 * web CalcSudokuEditor. The board keeps unequal sudoku's shape rules (N x N, boxes that
 * tile it or none). Format problems (block creating; the API's checkCalcSudoku rejects
 * them too): a number out of range for N, a gap holding both a sign and a number. The
 * edits here never make the second, but a canon can arrive with it. Overridable misread
 * warnings: no clues, givens that repeat or break a clue.
 */
object CalcSudokuAuthoring {
    const val PUZZLE_TYPE = 66

    fun draftFromCanon(canon: JsonObject): CalcSudokuDraft {
        val parsed = SudokuEngine.dims(canon)
        val n = parsed.size.coerceIn(CalcSudokuEngine.MIN_SIZE, CalcSudokuEngine.MAX_SIZE)
        val dims = if (n == parsed.size) parsed else SudokuEngine.Dims.boxless(n)
        val hints = UnequalSudokuEngine.parseGrid(canon["hints"], n, n)
        fun read(key: String, rows: Int, cols: Int) = UnequalSudokuEngine.parseGrid(canon[key], rows, cols).map { it.toList() }
        val givens = buildMap {
            for (r in 0 until n) for (c in 0 until n) {
                if (hints[r][c] in 1..n) put("$c,$r", hints[r][c])
            }
        }
        return CalcSudokuDraft(
            dims = dims,
            givens = givens,
            right = read("right", n, n - 1).map { row -> row.map { if (it in 0..2) it else 0 } },
            down = read("down", n - 1, n).map { row -> row.map { if (it in 0..2) it else 0 } },
            rightNum = read("right_num", n, n - 1),
            downNum = read("down_num", n - 1, n),
        )
    }

    fun canonFromDraft(draft: CalcSudokuDraft): JsonObject {
        val n = draft.size
        return JsonObject(
            shapeFields(draft.dims) + mapOf(
                "hints" to grid(List(n) { r -> List(n) { c -> draft.givens["$c,$r"]?.takeIf { it in 1..n } ?: 0 } }),
                "right" to grid(draft.right),
                "down" to grid(draft.down),
                "right_num" to grid(draft.rightNum),
                "down_num" to grid(draft.downNum),
            ),
        )
    }

    /** The canon's shape fields: none for the default 9x9, `boxes: false`, or the box size. */
    private fun shapeFields(dims: SudokuEngine.Dims): Map<String, JsonPrimitive> = when {
        !dims.boxes -> mapOf("boxes" to JsonPrimitive(false))
        dims == SudokuEngine.Dims() -> emptyMap()
        else -> mapOf("room_width" to JsonPrimitive(dims.roomWidth), "room_height" to JsonPrimitive(dims.roomHeight))
    }

    /** The box layouts an N x N board can take (unequal sudoku's). */
    fun boxOptions(size: Int): List<SudokuEngine.Dims> = UnequalSudokuAuthoring.boxOptions(size)

    /** The draft with another box layout of the same size; givens and clues are kept. */
    fun setBoxes(draft: CalcSudokuDraft, dims: SudokuEngine.Dims): CalcSudokuDraft =
        if (dims.size == draft.size) draft.copy(dims = dims) else draft

    /** The board to review on: the draft's clues with all-zero hints, so no cell is locked. */
    fun previewPuzzle(draft: CalcSudokuDraft): Puzzle = Puzzle(
        id = "admin-calc-sudoku-draft-${draft.size}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "calc-sudoku",
        puzzleTypeJpLabel = "演算ナンプレ",
        difficulty = 1,
        width = draft.size,
        height = draft.size,
        canonRepr = canonFromDraft(draft.copy(givens = emptyMap())),
    )

    private fun set(rows: List<List<Int>>, gap: Gap, f: (Int) -> Int) = rows.mapIndexed { r, row ->
        if (r != gap.row) row else row.mapIndexed { c, v -> if (c == gap.col) f(v) else v }
    }

    /** Cycle a gap's sign none -> < (∧) -> > (∨) -> none, dropping any number there. */
    fun cycleSign(draft: CalcSudokuDraft, gap: Gap): CalcSudokuDraft =
        if (gap.horizontal) {
            draft.copy(right = set(draft.right, gap) { (it + 1) % 3 }, rightNum = set(draft.rightNum, gap) { 0 })
        } else {
            draft.copy(down = set(draft.down, gap) { (it + 1) % 3 }, downNum = set(draft.downNum, gap) { 0 })
        }

    /** Set a gap's number (0 clears it: > 0 sum, < 0 difference), dropping any sign there. */
    fun setNumber(draft: CalcSudokuDraft, gap: Gap, value: Int): CalcSudokuDraft =
        if (gap.horizontal) {
            draft.copy(right = set(draft.right, gap) { 0 }, rightNum = set(draft.rightNum, gap) { value })
        } else {
            draft.copy(down = set(draft.down, gap) { 0 }, downNum = set(draft.downNum, gap) { value })
        }

    /** The number in [gap] (0 none). */
    fun numberAt(draft: CalcSudokuDraft, gap: Gap): Int =
        (if (gap.horizontal) draft.rightNum else draft.downNum)[gap.row][gap.col]

    /** Set (1-N) or clear (null) the given at "col,row". */
    fun setGiven(draft: CalcSudokuDraft, cell: String, digit: Int?): CalcSudokuDraft =
        draft.copy(givens = if (digit != null && digit in 1..draft.size) draft.givens + (cell to digit) else draft.givens - cell)

    /** Is [num] a possible gap number on an N x N board (0 = none)? Sums 3..2N-1, differences 1..N-1. */
    fun numberInRange(num: Int, n: Int): Boolean = when {
        num == 0 -> true
        num > 0 -> num in 3..(2 * n - 1)
        else -> -num in 1..(n - 1)
    }

    private fun label(gap: Gap): String =
        if (gap.horizontal) "R${gap.row + 1}C${gap.col + 1}-C${gap.col + 2}" else "R${gap.row + 1}-R${gap.row + 2}C${gap.col + 1}"

    /** Gaps with a format problem, for marking on the board. */
    fun problemGaps(draft: CalcSudokuDraft): Set<Gap> = formatProblemList(draft).map { it.first }.toSet()

    private fun formatProblemList(draft: CalcSudokuDraft): List<Pair<Gap, String>> {
        val n = draft.size
        return buildList {
            for (horizontal in listOf(true, false)) {
                val nums = if (horizontal) draft.rightNum else draft.downNum
                val signs = if (horizontal) draft.right else draft.down
                nums.forEachIndexed { r, row ->
                    row.forEachIndexed { c, num ->
                        if (num == 0) return@forEachIndexed
                        val gap = Gap(horizontal, r, c)
                        if (!numberInRange(num, n)) {
                            add(
                                gap to if (num > 0) "${label(gap)}: the sum $num can't be two different digits 1-$n (3-${2 * n - 1})."
                                else "${label(gap)}: the difference $num is too big for digits 1-$n (-1 to -${n - 1}).",
                            )
                        }
                        if (signs[r][c] != 0) add(gap to "${label(gap)}: holds both a sign and a number.")
                    }
                }
            }
        }
    }

    /** Format problems: block creating (port of the web calcSudokuFormatProblems). */
    fun formatProblems(draft: CalcSudokuDraft): List<String> = formatProblemList(draft).map { it.second }

    /** Format problems plus overridable misread warnings: the list that turns a batch tile red. */
    fun problems(draft: CalcSudokuDraft): List<String> {
        val puzzle = previewPuzzle(draft)
        val repeats = SudokuEngine.findConflicts(puzzle, draft.givens)
        val broken = CalcSudokuEngine.findBrokenClues(puzzle, draft.givens)
        val clues = listOf(draft.right, draft.down, draft.rightNum, draft.downNum).sumOf { g -> g.sumOf { row -> row.count { it != 0 } } }
        return buildList {
            addAll(formatProblems(draft))
            if (clues == 0) add("No signs or numbers between cells.")
            if (repeats.isNotEmpty()) {
                val where = if (draft.dims.boxes) "a row, column or box" else "a row or column"
                add("${repeats.size} givens repeat a digit in $where (red on the board).")
            }
            if (broken.isNotEmpty()) add("${broken.size} clues are broken by the givens (red on the board).")
        }
    }

    private fun grid(rows: List<List<Int>>): JsonArray =
        JsonArray(rows.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })
}
