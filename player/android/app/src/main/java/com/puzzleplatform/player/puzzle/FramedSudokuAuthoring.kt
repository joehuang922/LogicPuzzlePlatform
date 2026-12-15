package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.FramedSudokuEngine.SIZE
import com.puzzleplatform.player.puzzle.ZigzagSudokuEngine.Walls
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * A framed sudoku being reviewed in the Admin screen: the givens and the cage sums as
 * "col,row" -> number (givens 1-9, sums 1-405) and the cage walls, h 8x9 and v 9x8
 * (1 = wall). An empty board has every wall up and no sums.
 */
data class FramedSudokuDraft(
    val givens: Map<String, Int> = emptyMap(),
    val sums: Map<String, Int> = emptyMap(),
    val walls: Walls = Walls(
        h = List(SIZE - 1) { List(SIZE) { 1 } },
        v = List(SIZE) { List(SIZE - 1) { 1 } },
    ),
)

/**
 * Pure mapping and checks for authoring framed sudoku (type 65), the Android analog of
 * the web FramedSudokuEditor and framedSudokuRules. Walls and sums change freely; a wall
 * with one cage on both sides, a cage without a sum or with two, and a sum off its cage's
 * first cell are format problems (the API's semanticChecks[65] rejects them too).
 * Repeated givens, unreachable or broken sums, and sums not adding up to 405 are
 * overridable misread warnings.
 */
object FramedSudokuAuthoring {
    const val PUZZLE_TYPE = 65

    /** A full board's cages add up to nine rows of 1-9. */
    const val TOTAL = 405

    private fun keyed(grid: Array<IntArray>, valid: IntRange): Map<String, Int> = buildMap {
        for (r in 0 until SIZE) for (c in 0 until SIZE) {
            val v = grid.getOrNull(r)?.getOrNull(c) ?: 0
            if (v in valid) put("$c,$r", v)
        }
    }

    fun draftFromCanon(canon: JsonObject): FramedSudokuDraft = FramedSudokuDraft(
        givens = keyed(UnequalSudokuEngine.parseGrid(canon["hints"], SIZE, SIZE), 1..9),
        sums = keyed(UnequalSudokuEngine.parseGrid(canon["sums"], SIZE, SIZE), 1..TOTAL),
        walls = FramedSudokuEngine.parseWalls(canon),
    )

    fun canonFromDraft(draft: FramedSudokuDraft): JsonObject = JsonObject(
        mapOf(
            "hints" to grid(List(SIZE) { r -> List(SIZE) { c -> draft.givens["$c,$r"]?.takeIf { it in 1..9 } ?: 0 } }),
            "sums" to grid(List(SIZE) { r -> List(SIZE) { c -> draft.sums["$c,$r"]?.takeIf { it in 1..TOTAL } ?: 0 } }),
            "edges" to JsonObject(mapOf("h" to grid(draft.walls.h), "v" to grid(draft.walls.v))),
        ),
    )

    /** The draft's walls and sums as the board draws them. */
    fun frames(draft: FramedSudokuDraft): FramedSudokuEngine.Frames =
        FramedSudokuEngine.Frames(draft.walls, sumGrid(draft))

    private fun sumGrid(draft: FramedSudokuDraft): Array<IntArray> =
        Array(SIZE) { r -> IntArray(SIZE) { c -> draft.sums["$c,$r"]?.takeIf { it in 1..TOTAL } ?: 0 } }

    /** The board to review on: the draft's cages with all-zero hints, so no cell is locked. */
    fun previewPuzzle(draft: FramedSudokuDraft): Puzzle = Puzzle(
        id = "admin-framed-sudoku-draft",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "framed-sudoku",
        puzzleTypeJpLabel = "フレーム数独",
        difficulty = 1,
        width = SIZE,
        height = SIZE,
        canonRepr = canonFromDraft(draft.copy(givens = emptyMap())),
    )

    /** Set (1-9) or clear (null) the given at "col,row". */
    fun setGiven(draft: FramedSudokuDraft, cell: String, digit: Int?): FramedSudokuDraft =
        draft.copy(givens = if (digit != null && digit in 1..9) draft.givens + (cell to digit) else draft.givens - cell)

    /** Type a digit onto the sum at "col,row" (at most three digits, as the web editor). */
    fun typeSumDigit(draft: FramedSudokuDraft, cell: String, digit: Int): FramedSudokuDraft {
        val next = "${draft.sums[cell] ?: ""}$digit".take(3).toInt()
        return if (next in 1..TOTAL) draft.copy(sums = draft.sums + (cell to next)) else draft
    }

    /** Clear the sum at "col,row". */
    fun clearSum(draft: FramedSudokuDraft, cell: String): FramedSudokuDraft = draft.copy(sums = draft.sums - cell)

    /** Toggle the wall under (row, col) ([horizontal]) or right of it. Off-board edges are ignored. */
    fun toggleWall(draft: FramedSudokuDraft, horizontal: Boolean, row: Int, col: Int): FramedSudokuDraft {
        fun flipped(rows: List<List<Int>>) = rows.mapIndexed { r, line ->
            if (r != row) line else line.mapIndexed { c, v -> if (c == col) 1 - v else v }
        }
        val w = draft.walls
        return if (horizontal) {
            if (row !in 0 until SIZE - 1 || col !in 0 until SIZE) draft else draft.copy(walls = w.copy(h = flipped(w.h)))
        } else {
            if (row !in 0 until SIZE || col !in 0 until SIZE - 1) draft else draft.copy(walls = w.copy(v = flipped(w.v)))
        }
    }

    /**
     * A tap at fractional cell coords in Cages mode: the inner edge within [EDGE_HIT] of
     * a cell of it, as (horizontal, row, col) for [toggleWall]; null when the tap is in a
     * cell's middle (it then picks that cell's sum) or on the outer border.
     */
    fun edgeAt(fc: Float, fr: Float): Triple<Boolean, Int, Int>? {
        val col = fc.toInt().coerceIn(0, SIZE - 1)
        val row = fr.toInt().coerceIn(0, SIZE - 1)
        val dx = fc - col
        val dy = fr - row
        val options = buildList {
            if (col > 0) add(dx to Triple(false, row, col - 1))
            if (col < SIZE - 1) add((1 - dx) to Triple(false, row, col))
            if (row > 0) add(dy to Triple(true, row - 1, col))
            if (row < SIZE - 1) add((1 - dy) to Triple(true, row, col))
        }
        return options.filter { it.first <= EDGE_HIT }.minByOrNull { it.first }?.second
    }

    /** How near a line (in cells) a Cages-mode tap toggles its wall. */
    const val EDGE_HIT = 0.22f

    /** Each cage's cells (row, col) in reading order, its first cell first. */
    private fun cageCells(walls: Walls): List<List<Pair<Int, Int>>> {
        val ids = ZigzagSudokuEngine.rooms(walls)
        return (0 until SIZE * SIZE).groupBy { ids[it / SIZE][it % SIZE] }.toSortedMap().values
            .map { list -> list.map { it / SIZE to it % SIZE } }
    }

    /** Cells ("col,row") on either side of a wall that doesn't close off a cage. */
    fun danglingWallCells(walls: Walls): Set<String> = ZigzagSudokuAuthoring.danglingWallCells(walls)

    /**
     * Problems that block creating the question: port of the web
     * framedSudokuFormatProblems (and the API's semanticChecks[65]). Message -> cells.
     */
    fun formatProblemCells(draft: FramedSudokuDraft): List<Pair<String, Set<String>>> = buildList {
        val dangling = danglingWallCells(draft.walls)
        if (dangling.isNotEmpty()) add("A cage wall doesn't close off a cage (same cage on both sides)." to dangling)
        val noSum = mutableSetOf<String>()
        val manySums = mutableSetOf<String>()
        val offHead = mutableSetOf<String>()
        for (cells in cageCells(draft.walls)) {
            val keys = cells.map { (r, c) -> "$c,$r" }
            val summed = keys.filter { (draft.sums[it] ?: 0) > 0 }
            when {
                summed.isEmpty() -> noSum += keys
                summed.size > 1 -> manySums += summed
                summed[0] != keys[0] -> { offHead += summed[0]; offHead += keys[0] }
            }
        }
        if (noSum.isNotEmpty()) add("A cage has no sum." to noSum)
        if (manySums.isNotEmpty()) add("A cage has more than one sum." to manySums)
        if (offHead.isNotEmpty()) add("A cage's sum must sit on its first cell (top row, leftmost)." to offHead)
    }

    fun formatProblems(draft: FramedSudokuDraft): List<String> = formatProblemCells(draft).map { it.first }

    /**
     * Likely misreads (overridable), the web framedSudokuWarnings: givens repeating in a
     * row, column or box; a sum its cage can't reach; givens that break a sum; sums of a
     * fully summed board not adding up to 405; no givens and no cages.
     */
    fun warnings(draft: FramedSudokuDraft): List<String> {
        val grid = FramedSudokuEngine.grid(Array(SIZE) { IntArray(SIZE) }, draft.givens)
        val repeats = ZigzagSudokuEngine.conflicts(grid, ZigzagSudokuEngine.rooms(Walls.boxes()))
        val cages = FramedSudokuEngine.cages(draft.walls, sumGrid(draft))
        val total = cages.sumOf { it.sum }
        return buildList {
            if (repeats.isNotEmpty()) add("${repeats.size} givens repeat a digit in a row, column or box (red on the board).")
            if (cages.any { it.sum > 0 && (it.sum < it.cells.size || it.sum > 9 * it.cells.size) }) {
                add("A sum its cage can't reach (check the sum or the cage).")
            }
            if (cages.isNotEmpty() && cages.all { it.sum > 0 } && total != TOTAL) {
                add("The sums add up to $total, not $TOTAL (check each sum).")
            }
            if (FramedSudokuEngine.brokenCages(cages, grid).second.isNotEmpty()) add("Givens break their cage's sum (red sum).")
            if (draft.givens.isEmpty() && cages.size <= 1) add("No givens and no cages.")
        }
    }

    /** Format problems plus overridable misread warnings: the list that turns a batch tile red. */
    fun problems(draft: FramedSudokuDraft): List<String> = formatProblems(draft) + warnings(draft)

    private fun grid(rows: List<List<Int>>): JsonArray =
        JsonArray(rows.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })
}
