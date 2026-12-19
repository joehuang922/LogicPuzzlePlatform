package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import kotlinx.serialization.json.JsonObject

/**
 * Calc sudoku (演算ナンプレ, puzzle type 66). Ports:
 *  - answer extraction from frontend/src/extractors/calcSudoku.ts
 *  - progress from frontend/src/progress/calcSudoku.ts
 *  - conflict/completion logic from frontend/src/components/calcSudokuRules.ts
 *
 * canonRepr: unequal sudoku's { hints, right, down } (with its shape fields) plus
 * right_num N x N-1 / down_num N-1 x N in the same gaps: 0 none, > 0 the two cells' sum,
 * < 0 their difference in either order. A gap holds a sign or a number; neighbours with
 * no clue are unconstrained.
 * answer: { hints, notes } exactly as sudoku's.
 *
 * The answer, progress, saved-answer restore and on-track check only read `hints`, so
 * they are [SudokuEngine]'s. On top of sudoku's repeats, a clue whose two filled cells
 * break it is a conflict, for both cells and the gap.
 */
object CalcSudokuEngine : PuzzleEngine {
    override val puzzleType: Int = 66

    const val MIN_SIZE = 4
    const val MAX_SIZE = 9

    /** The board's shape (N, boxes) from its canon, as unequal sudoku. */
    fun dims(puzzle: Puzzle): SudokuEngine.Dims = SudokuEngine.dims(puzzle)

    /** N, the board's side. */
    fun size(puzzle: Puzzle): Int = dims(puzzle).size

    fun parseHints(puzzle: Puzzle): Array<IntArray> = SudokuEngine.parseHints(puzzle)

    fun parseSigns(puzzle: Puzzle): UnequalSudokuEngine.Signs = UnequalSudokuEngine.parseSigns(puzzle.canonRepr)

    /** The gaps' numbers (sum > 0, difference < 0), right N x N-1 and down N-1 x N; absent reads 0. */
    fun parseNumbers(puzzle: Puzzle): UnequalSudokuEngine.Signs = parseNumbers(puzzle.canonRepr)

    fun parseNumbers(canon: JsonObject): UnequalSudokuEngine.Signs {
        val n = SudokuEngine.dims(canon).size
        return UnequalSudokuEngine.Signs(
            right = UnequalSudokuEngine.parseGrid(canon["right_num"], n, n - 1),
            down = UnequalSudokuEngine.parseGrid(canon["down_num"], n - 1, n),
        )
    }

    /**
     * Does the pair (a, b) across a gap hold? [sign] 1: a < b, 2: a > b; [num] > 0:
     * a + b = num, < 0: |a - b| = -num. An empty cell (0) never breaks it.
     */
    fun calcHolds(sign: Int, num: Int, a: Int, b: Int): Boolean {
        if (a == 0 || b == 0) return true
        if (sign == 1 && a >= b) return false
        if (sign == 2 && a <= b) return false
        if (num > 0 && a + b != num) return false
        if (num < 0 && kotlin.math.abs(a - b) != -num) return false
        return true
    }

    /** The merged hint + entered grid (pencil marks ignored). */
    fun grid(hints: Array<IntArray>, userValues: Map<String, Int>): Array<IntArray> =
        UnequalSudokuEngine.grid(hints, userValues)

    /** Clues broken by two filled cells. */
    fun brokenClues(grid: Array<IntArray>, signs: UnequalSudokuEngine.Signs, nums: UnequalSudokuEngine.Signs): Set<Gap> {
        val broken = mutableSetOf<Gap>()
        val n = grid.size
        for (r in 0 until n) {
            for (c in 0 until n) {
                if (c < n - 1 && !calcHolds(signs.right[r][c], nums.right[r][c], grid[r][c], grid[r][c + 1])) {
                    broken.add(Gap(true, r, c))
                }
                if (r < n - 1 && !calcHolds(signs.down[r][c], nums.down[r][c], grid[r][c], grid[r + 1][c])) {
                    broken.add(Gap(false, r, c))
                }
            }
        }
        return broken
    }

    fun findBrokenClues(puzzle: Puzzle, userValues: Map<String, Int>): Set<Gap> =
        brokenClues(grid(parseHints(puzzle), userValues), parseSigns(puzzle), parseNumbers(puzzle))

    /** Conflicting cells: sudoku's repeats plus both cells of every broken clue. */
    fun findConflicts(puzzle: Puzzle, userValues: Map<String, Int>): Set<String> =
        SudokuEngine.findConflicts(puzzle, userValues) + UnequalSudokuEngine.cellsOf(findBrokenClues(puzzle, userValues))

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject =
        SudokuEngine.extractAnswer(puzzle, userValues)

    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double =
        SudokuEngine.computeProgress(puzzle, userValues)

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> =
        SudokuEngine.restoreUserValues(puzzle, answer)

    /** All N x N cells filled, no repeats, every clue holds. */
    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val g = grid(parseHints(puzzle), userValues)
        if (g.any { row -> row.any { it == 0 } }) return false
        return findConflicts(puzzle, userValues).isEmpty()
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? =
        SudokuEngine.matchesSolution(puzzle, userValues)
}
