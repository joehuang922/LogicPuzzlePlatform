package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.ArrowSudokuEngine.SIZE
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max

/**
 * An arrow sudoku being reviewed in the Admin screen: the givens as "col,row" -> 1-9 and
 * the arrows, each its cells as (row, col) from the circle to the arrowhead.
 */
data class ArrowSudokuDraft(
    val givens: Map<String, Int> = emptyMap(),
    val arrows: List<List<Pair<Int, Int>>> = emptyList(),
)

/**
 * Pure mapping and checks for authoring arrow sudoku (type 72), the Android analog of the
 * web ArrowSudokuEditor and arrowSudokuRules. Arrows are drawn and deleted freely; one
 * without a cell after its circle, off the board, jumping between cells, or sharing a cell
 * is a format problem (the API's semanticChecks[72] rejects them too). Repeated givens and
 * sums that can't work out are overridable misread warnings.
 */
object ArrowSudokuAuthoring {
    const val PUZZLE_TYPE = 72

    /** How near a cell's centre (in cells) a drag must pass to reach it. */
    private const val CELL_HIT = 0.35f

    /** A fast drag is walked in steps this long (in cells), so it skips no cell. */
    private const val DRAG_STEP = 0.1f

    fun draftFromCanon(canon: JsonObject): ArrowSudokuDraft = ArrowSudokuDraft(
        givens = buildMap {
            val hints = UnequalSudokuEngine.parseGrid(canon["hints"], SIZE, SIZE)
            for (r in 0 until SIZE) for (c in 0 until SIZE) if (hints[r][c] in 1..9) put("$c,$r", hints[r][c])
        },
        arrows = ArrowSudokuEngine.parseArrows(canon),
    )

    fun canonFromDraft(draft: ArrowSudokuDraft): JsonObject = JsonObject(
        mapOf(
            "hints" to JsonArray(List(SIZE) { r ->
                JsonArray(List(SIZE) { c -> JsonPrimitive(draft.givens["$c,$r"]?.takeIf { it in 1..9 } ?: 0) })
            }),
            "arrows" to JsonArray(draft.arrows.map { arrow ->
                JsonArray(arrow.map { (r, c) -> JsonArray(listOf(JsonPrimitive(r), JsonPrimitive(c))) })
            }),
        ),
    )

    /** The board to review on: the draft's arrows with all-zero hints, so no cell is locked. */
    fun previewPuzzle(draft: ArrowSudokuDraft): Puzzle = Puzzle(
        id = "admin-arrow-sudoku-draft",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "arrow-sudoku",
        puzzleTypeJpLabel = "アローナンプレ",
        difficulty = 1,
        width = SIZE,
        height = SIZE,
        canonRepr = canonFromDraft(draft.copy(givens = emptyMap())),
    )

    /** Set (1-9) or clear (null) the given at "col,row". */
    fun setGiven(draft: ArrowSudokuDraft, cell: String, digit: Int?): ArrowSudokuDraft =
        draft.copy(givens = if (digit != null && digit in 1..9) draft.givens + (cell to digit) else draft.givens - cell)

    /** Add a drawn arrow (circle first); shorter than 2 cells is ignored. */
    fun addArrow(draft: ArrowSudokuDraft, arrow: List<Pair<Int, Int>>): ArrowSudokuDraft =
        if (arrow.size < 2) draft else draft.copy(arrows = draft.arrows + listOf(arrow))

    /** Delete the first arrow on (col, row), if any. */
    fun removeArrowAt(draft: ArrowSudokuDraft, col: Int, row: Int): ArrowSudokuDraft {
        val i = draft.arrows.indexOfFirst { (row to col) in it }
        return if (i < 0) draft else draft.copy(arrows = draft.arrows.filterIndexed { j, _ -> j != i })
    }

    /**
     * The cell (row, col) a drag at fractional cell coords has reached: only near a cell's
     * centre, so a diagonal drag doesn't pick up the cells whose corner it clips.
     */
    fun cellAt(fc: Float, fr: Float): Pair<Int, Int>? {
        val c = floor(fc).toInt()
        val r = floor(fr).toInt()
        if (r !in 0 until SIZE || c !in 0 until SIZE) return null
        return if (hypot(fc - c - 0.5f, fr - r - 0.5f) <= CELL_HIT) r to c else null
    }

    /** The arrow being drawn after the drag reaches [cell]: one more step, or one back. */
    fun extendArrow(arrow: List<Pair<Int, Int>>, cell: Pair<Int, Int>): List<Pair<Int, Int>> {
        val last = arrow.lastOrNull() ?: return listOf(cell)
        if (arrow.size >= 2 && cell == arrow[arrow.size - 2]) return arrow.dropLast(1)
        if (!neighbours(last, cell) || cell in arrow) return arrow
        return arrow + cell
    }

    /** The arrow being drawn after the drag moves [from] -> [to], fractional (col, row) points. */
    fun dragArrow(arrow: List<Pair<Int, Int>>, from: Pair<Float, Float>, to: Pair<Float, Float>): List<Pair<Int, Int>> {
        val dx = to.first - from.first
        val dy = to.second - from.second
        val steps = max(1, ceil(hypot(dx, dy) / DRAG_STEP).toInt())
        return (1..steps).fold(arrow) { drawn, i ->
            cellAt(from.first + dx * i / steps, from.second + dy * i / steps)?.let { extendArrow(drawn, it) } ?: drawn
        }
    }

    private fun neighbours(a: Pair<Int, Int>, b: Pair<Int, Int>): Boolean =
        max(abs(a.first - b.first), abs(a.second - b.second)) == 1

    /**
     * Problems that block creating the question: port of the web arrowSudokuFormatProblems
     * (and the API's semanticChecks[72]). Message -> cells ("col,row").
     */
    fun formatProblemCells(draft: ArrowSudokuDraft): List<Pair<String, Set<String>>> {
        val short = mutableSetOf<String>()
        val off = mutableSetOf<String>()
        val jumps = mutableSetOf<String>()
        val shared = mutableSetOf<String>()
        val seen = mutableSetOf<Pair<Int, Int>>()
        for (arrow in draft.arrows) {
            if (arrow.size < 2) arrow.mapTo(short, ::keyOf)
            arrow.forEachIndexed { j, cell ->
                if (cell.first !in 0 until SIZE || cell.second !in 0 until SIZE) off += keyOf(cell)
                if (j > 0 && !neighbours(arrow[j - 1], cell)) {
                    jumps += keyOf(arrow[j - 1])
                    jumps += keyOf(cell)
                }
                if (!seen.add(cell)) shared += keyOf(cell)
            }
        }
        return buildList {
            if (draft.arrows.any { it.size < 2 }) add("An arrow needs a circle and at least one more cell" to short)
            if (off.isNotEmpty()) add("An arrow leaves the board" to off)
            if (jumps.isNotEmpty()) add("An arrow jumps between cells that aren't neighbours" to jumps)
            if (shared.isNotEmpty()) add("A cell is used twice by arrows" to shared)
        }
    }

    fun formatProblems(draft: ArrowSudokuDraft): List<String> = formatProblemCells(draft).map { it.first }

    /**
     * The least sum an arrow's cells after its circle can have, with different digits where
     * two share a row, column or box (the web leastArrowSum).
     */
    fun leastArrowSum(arrow: List<Pair<Int, Int>>): Int {
        val cells = arrow.drop(1)
        // More than nine cells sum to over 9 whatever they hold.
        if (cells.size > SIZE) return cells.size
        fun peers(a: Pair<Int, Int>, b: Pair<Int, Int>) =
            a.first == b.first || a.second == b.second ||
                (a.first / 3 == b.first / 3 && a.second / 3 == b.second / 3)
        var best = Int.MAX_VALUE
        val digits = IntArray(cells.size)
        fun place(i: Int, sum: Int) {
            if (sum + cells.size - i >= best) return
            if (i == cells.size) {
                best = sum
                return
            }
            for (v in 1..SIZE) {
                if ((0 until i).any { digits[it] == v && peers(cells[i], cells[it]) }) continue
                digits[i] = v
                place(i + 1, sum + v)
            }
        }
        place(0, 0)
        return best
    }

    /** Likely misreads (overridable), the web arrowSudokuWarnings. */
    fun warnings(draft: ArrowSudokuDraft): List<String> {
        val grid = ArrowSudokuEngine.grid(Array(SIZE) { IntArray(SIZE) }, draft.givens)
        return buildList {
            if (ArrowSudokuEngine.conflicts(grid, emptyList()).isNotEmpty()) add("Givens repeat in a row, column or box")
            if (draft.arrows.any { leastArrowSum(it) > 9 }) add("An arrow's digits can't add up to 9 or less")
            if (ArrowSudokuEngine.brokenArrows(draft.arrows, grid).first.isNotEmpty()) add("Givens break an arrow's sum")
            if (draft.arrows.isEmpty()) add("No arrows")
            if (draft.givens.isEmpty()) add("No givens")
        }
    }

    /** Format problems plus overridable misread warnings: the list that turns a batch tile red. */
    fun problems(draft: ArrowSudokuDraft): List<String> = formatProblems(draft) + warnings(draft)

    private fun keyOf(cell: Pair<Int, Int>) = "${cell.second},${cell.first}"
}
