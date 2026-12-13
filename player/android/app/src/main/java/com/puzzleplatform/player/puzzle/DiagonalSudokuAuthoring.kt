package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.DiagonalSudokuEngine.SIZE
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * A diagonal sudoku being reviewed in the Admin screen: the givens as "col,row" -> digit
 * (the map the player board renders, so every cell stays editable on an all-zero
 * preview canon).
 */
data class DiagonalSudokuDraft(
    val givens: Map<String, Int> = emptyMap(),
)

/**
 * Pure mapping and checks for authoring diagonal sudoku (type 63), the Android analog of
 * the web DiagonalSudokuEditor. The board is always 9x9 and the canon is just the givens,
 * so there are no format problems; repeated givens (row, column, box or diagonal) and an
 * empty board are overridable warnings.
 */
object DiagonalSudokuAuthoring {
    const val PUZZLE_TYPE = 63

    fun draftFromCanon(canon: JsonObject): DiagonalSudokuDraft {
        val hints = UnequalSudokuEngine.parseGrid(canon["hints"], SIZE, SIZE)
        val givens = buildMap {
            for (r in 0 until SIZE) for (c in 0 until SIZE) {
                if (hints[r][c] in 1..9) put("$c,$r", hints[r][c])
            }
        }
        return DiagonalSudokuDraft(givens = givens)
    }

    fun canonFromDraft(draft: DiagonalSudokuDraft): JsonObject = JsonObject(
        mapOf(
            "hints" to JsonArray(
                List(SIZE) { r ->
                    JsonArray(List(SIZE) { c -> JsonPrimitive(draft.givens["$c,$r"]?.takeIf { it in 1..9 } ?: 0) })
                },
            ),
        ),
    )

    /** The board to review on: all-zero hints, so no cell is locked. */
    fun previewPuzzle(draft: DiagonalSudokuDraft): Puzzle = Puzzle(
        id = "admin-diagonal-sudoku-draft",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "diagonal-sudoku",
        puzzleTypeJpLabel = "対角線数独",
        difficulty = 1,
        width = SIZE,
        height = SIZE,
        canonRepr = canonFromDraft(draft.copy(givens = emptyMap())),
    )

    /** Set (1-9) or clear (null) the given at "col,row". */
    fun setGiven(draft: DiagonalSudokuDraft, cell: String, digit: Int?): DiagonalSudokuDraft =
        draft.copy(givens = if (digit != null && digit in 1..9) draft.givens + (cell to digit) else draft.givens - cell)

    /** Nothing blocks creating the question: the canon is only the givens. */
    fun formatProblems(@Suppress("UNUSED_PARAMETER") draft: DiagonalSudokuDraft): List<String> = emptyList()

    /** Givens ("col,row") that repeat a digit in a row, column, box or diagonal. */
    fun repeatedGivens(draft: DiagonalSudokuDraft): Set<String> =
        DiagonalSudokuEngine.conflicts(DiagonalSudokuEngine.grid(Array(SIZE) { IntArray(SIZE) }, draft.givens))

    /** Overridable misread warnings: the list that turns a batch tile red. */
    fun problems(draft: DiagonalSudokuDraft): List<String> {
        val repeats = repeatedGivens(draft)
        return buildList {
            addAll(formatProblems(draft))
            if (repeats.isNotEmpty()) {
                add("${repeats.size} givens repeat a digit in a row, column, box or diagonal (red on the board).")
            }
            if (draft.givens.isEmpty()) add("No givens.")
        }
    }
}
