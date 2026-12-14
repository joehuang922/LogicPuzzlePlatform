package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * A joint sudoku being reviewed in the Admin screen: the board's side N (4..9), the
 * givens as "col,row" -> digit (the map the player board renders, so every cell stays
 * editable on an all-zero preview canon) and the joints, right N x N-1 and down N-1 x N
 * (1 joint, 0 none).
 */
data class JointSudokuDraft(
    val size: Int = 7,
    val givens: Map<String, Int> = emptyMap(),
    val right: List<List<Int>> = List(size) { List(size - 1) { 0 } },
    val down: List<List<Int>> = List(size - 1) { List(size) { 0 } },
)

/**
 * Pure mapping and checks for authoring joint sudoku (type 64), the Android analog of
 * the web JointSudokuEditor. Every edit keeps an N x N board (4..9), so there are no
 * format problems, only overridable misread warnings: no givens, givens that repeat in a
 * row or column, and given pairs that break their joint (joined but not consecutive,
 * consecutive without a joint).
 */
object JointSudokuAuthoring {
    const val PUZZLE_TYPE = 64

    fun draftFromCanon(canon: JsonObject): JointSudokuDraft {
        val n = ((canon["hints"] as? JsonArray)?.size ?: 7).coerceIn(JointSudokuEngine.MIN_SIZE, JointSudokuEngine.MAX_SIZE)
        val hints = UnequalSudokuEngine.parseGrid(canon["hints"], n, n)
        val joints = JointSudokuEngine.parseJoints(JsonObject(canon + ("hints" to grid(List(n) { List(n) { 0 } }))))
        val givens = buildMap {
            for (r in 0 until n) for (c in 0 until n) {
                if (hints[r][c] in 1..n) put("$c,$r", hints[r][c])
            }
        }
        return JointSudokuDraft(
            size = n,
            givens = givens,
            right = joints.right.map { it.toList() },
            down = joints.down.map { it.toList() },
        )
    }

    fun canonFromDraft(draft: JointSudokuDraft): JsonObject {
        val n = draft.size
        return JsonObject(
            mapOf(
                "hints" to grid(List(n) { r -> List(n) { c -> draft.givens["$c,$r"]?.takeIf { it in 1..n } ?: 0 } }),
                "right" to grid(draft.right),
                "down" to grid(draft.down),
            ),
        )
    }

    /** The board to review on: the draft's joints with all-zero hints, so no cell is locked. */
    fun previewPuzzle(draft: JointSudokuDraft): Puzzle = Puzzle(
        id = "admin-joint-sudoku-draft-${draft.size}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "joint-sudoku",
        puzzleTypeJpLabel = "ジョイント数独",
        difficulty = 1,
        width = draft.size,
        height = draft.size,
        canonRepr = canonFromDraft(draft.copy(givens = emptyMap())),
    )

    /** Toggle a gap's joint. */
    fun toggleJoint(draft: JointSudokuDraft, gap: Gap): JointSudokuDraft {
        fun toggled(rows: List<List<Int>>) = rows.mapIndexed { r, row ->
            if (r != gap.row) row else row.mapIndexed { c, v -> if (c == gap.col) 1 - v else v }
        }
        return if (gap.horizontal) draft.copy(right = toggled(draft.right)) else draft.copy(down = toggled(draft.down))
    }

    /** Set (1-N) or clear (null) the given at "col,row". */
    fun setGiven(draft: JointSudokuDraft, cell: String, digit: Int?): JointSudokuDraft =
        draft.copy(givens = if (digit != null && digit in 1..draft.size) draft.givens + (cell to digit) else draft.givens - cell)

    /**
     * The board resized to [n] x [n] (4..9): a row and a column added or removed at the
     * bottom / right. The top-left givens and joints are kept; givens above [n] drop.
     */
    fun resize(draft: JointSudokuDraft, n: Int): JointSudokuDraft {
        if (n < JointSudokuEngine.MIN_SIZE || n > JointSudokuEngine.MAX_SIZE || n == draft.size) return draft
        fun fit(rows: List<List<Int>>, h: Int, w: Int) = List(h) { r -> List(w) { c -> rows.getOrNull(r)?.getOrNull(c) ?: 0 } }
        val givens = draft.givens.filter { (key, v) ->
            val (c, r) = key.split(",").map { it.toInt() }
            c < n && r < n && v <= n
        }
        return JointSudokuDraft(n, givens, fit(draft.right, n, n - 1), fit(draft.down, n - 1, n))
    }

    /** No format problems: every edit keeps an N x N board. */
    fun formatProblems(@Suppress("UNUSED_PARAMETER") draft: JointSudokuDraft): List<String> = emptyList()

    /** Overridable misread warnings: the list that turns a batch tile red. */
    fun problems(draft: JointSudokuDraft): List<String> {
        val puzzle = previewPuzzle(draft)
        val repeats = SudokuEngine.findConflicts(JointSudokuEngine.asBoxless(puzzle), draft.givens)
        val broken = JointSudokuEngine.findBrokenJoints(puzzle, draft.givens)
        return buildList {
            if (draft.givens.isEmpty()) add("No givens.")
            if (repeats.isNotEmpty()) add("${repeats.size} givens repeat a digit in a row or column (red on the board).")
            if (broken.isNotEmpty()) {
                add("${broken.size} neighbouring givens break their joint: joined but not consecutive, or consecutive without a joint (red on the board).")
            }
        }
    }

    private fun grid(rows: List<List<Int>>): JsonArray =
        JsonArray(rows.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })
}
