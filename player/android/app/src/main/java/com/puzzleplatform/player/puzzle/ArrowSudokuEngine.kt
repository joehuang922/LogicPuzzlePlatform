package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/**
 * Arrow sudoku (アローナンプレ, puzzle type 72). Ports:
 *  - answer extraction from frontend/src/extractors/arrowSudoku.ts
 *  - progress from frontend/src/progress/arrowSudoku.ts
 *  - conflict/completion logic from frontend/src/components/SudokuBoard.tsx with the
 *    arrows of frontend/src/components/arrowSudokuRules.ts
 *
 * canonRepr: { hints: number[][], arrows: [row, col][][] } — the standard 9x9 with 3x3
 * boxes. Each arrow lists its cells from the circle to the arrowhead, neighbours
 * (diagonals included) one after another; the circle's digit is the sum of the other
 * cells' digits, which may repeat where the cells share no row, column or box.
 * answer: { hints, notes } exactly as sudoku's.
 */
object ArrowSudokuEngine : PuzzleEngine {
    override val puzzleType: Int = 72

    const val SIZE = 9

    fun parseHints(puzzle: Puzzle): Array<IntArray> = SudokuEngine.parseHints(puzzle)

    /** The canon's arrows, each its cells as (row, col), circle first. */
    fun parseArrows(canon: JsonObject): List<List<Pair<Int, Int>>> =
        (canon["arrows"] as? JsonArray).orEmpty().mapNotNull { arrow ->
            (arrow as? JsonArray)?.mapNotNull { cell ->
                val at = (cell as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.intOrNull }
                if (at?.size == 2) at[0] to at[1] else null
            }
        }

    /** The merged hint + entered grid (pencil marks ignored). */
    fun grid(hints: Array<IntArray>, userValues: Map<String, Int>): Array<IntArray> =
        ZigzagSudokuEngine.grid(hints, userValues)

    /**
     * Arrows the grid already breaks (the web brokenArrows). With the circle filled: a full
     * arrow that misses it, or filled digits plus 1 per empty cell over it. With the circle
     * empty: a sum that must go over 9. Returns the arrows' filled cells ("col,row") and
     * their indices.
     */
    fun brokenArrows(arrows: List<List<Pair<Int, Int>>>, grid: Array<IntArray>): Pair<Set<String>, Set<Int>> {
        val cells = mutableSetOf<String>()
        val broken = mutableSetOf<Int>()
        arrows.forEachIndexed { i, arrow ->
            if (arrow.size < 2) return@forEachIndexed
            val digits = arrow.map { (r, c) -> grid.getOrNull(r)?.getOrNull(c) ?: 0 }
            val circle = digits[0]
            val rest = digits.drop(1)
            val empty = rest.count { it == 0 }
            val least = rest.sum() + empty
            val ok = if (circle > 0 && empty == 0) least == circle else least <= (if (circle > 0) circle else 9)
            if (ok) return@forEachIndexed
            broken += i
            arrow.forEachIndexed { j, (r, c) -> if (digits[j] > 0) cells += "$c,$r" }
        }
        return cells to broken
    }

    private val BOXES by lazy { ZigzagSudokuEngine.rooms(ZigzagSudokuEngine.Walls.boxes()) }

    /** Cells ("col,row") whose digit repeats in a row, column or box, or that sit on a broken arrow. */
    fun conflicts(grid: Array<IntArray>, arrows: List<List<Pair<Int, Int>>>): Set<String> =
        ZigzagSudokuEngine.conflicts(grid, BOXES) + brokenArrows(arrows, grid).first

    fun findConflicts(puzzle: Puzzle, userValues: Map<String, Int>): Set<String> =
        conflicts(grid(parseHints(puzzle), userValues), parseArrows(puzzle.canonRepr))

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject =
        SudokuEngine.extractAnswer(puzzle, userValues)

    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double =
        SudokuEngine.computeProgress(puzzle, userValues)

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> =
        SudokuEngine.restoreUserValues(puzzle, answer)

    /** All 81 cells filled, no row, column or box repeats a digit, and every arrow adds up. */
    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val g = grid(parseHints(puzzle), userValues)
        if (g.any { row -> row.any { it == 0 } }) return false
        return conflicts(g, parseArrows(puzzle.canonRepr)).isEmpty()
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? =
        SudokuEngine.matchesSolution(puzzle, userValues)
}
