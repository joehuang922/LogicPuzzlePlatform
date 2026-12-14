package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * Joint sudoku (ジョイント数独, puzzle type 64). Ports:
 *  - answer extraction from frontend/src/extractors/jointSudoku.ts
 *  - progress from frontend/src/progress/jointSudoku.ts
 *  - conflict/completion logic from frontend/src/components/jointSudokuRules.ts
 *
 * canonRepr: { hints, right, down } — an N x N board (4..9, N the side of hints) with
 * rows and columns only. right N x N-1 / down N-1 x N: 1 = a joint between (r,c) and its
 * right / lower neighbour, 0 = none. Joined cells hold consecutive digits; unjoined
 * neighbours never do.
 * answer: { hints, notes } exactly as sudoku's.
 *
 * The answer, progress, saved-answer restore and on-track check only read `hints`, so
 * they are [SudokuEngine]'s on the board read as boxless ([asBoxless]). On top of the
 * row/column repeats, a pair whose two filled cells break it (a joint that isn't
 * consecutive, an unjoined pair that is) is a conflict, for both cells and the gap.
 */
object JointSudokuEngine : PuzzleEngine {
    override val puzzleType: Int = 64

    const val MIN_SIZE = 4
    const val MAX_SIZE = 9

    /** The puzzle with `boxes: false`, so [SudokuEngine] reads it as N x N, rows and columns only. */
    fun asBoxless(puzzle: Puzzle): Puzzle =
        puzzle.copy(canonRepr = JsonObject(puzzle.canonRepr + ("boxes" to JsonPrimitive(false))))

    /** The board's shape: N x N, no boxes. */
    fun dims(puzzle: Puzzle): SudokuEngine.Dims = SudokuEngine.Dims.boxless(size(puzzle))

    /** N, the board's side (the hints' row count). */
    fun size(puzzle: Puzzle): Int = SudokuEngine.dims(asBoxless(puzzle)).size

    fun parseHints(puzzle: Puzzle): Array<IntArray> = SudokuEngine.parseHints(asBoxless(puzzle))

    /** The puzzle's joints, right N x N-1 and down N-1 x N, as 0/1. */
    fun parseJoints(puzzle: Puzzle): UnequalSudokuEngine.Signs = parseJoints(puzzle.canonRepr)

    fun parseJoints(canon: JsonObject): UnequalSudokuEngine.Signs {
        val n = SudokuEngine.dims(JsonObject(canon + ("boxes" to JsonPrimitive(false)))).size
        fun read(key: String, rows: Int, cols: Int) =
            UnequalSudokuEngine.parseGrid(canon[key], rows, cols).map { row -> row.map { if (it == 1) 1 else 0 }.toIntArray() }
                .toTypedArray()
        return UnequalSudokuEngine.Signs(right = read("right", n, n - 1), down = read("down", n - 1, n))
    }

    /** Does the pair hold? Joined: the digits differ by 1; unjoined: they don't. Empty never breaks it. */
    fun jointHolds(joint: Int, a: Int, b: Int): Boolean =
        a == 0 || b == 0 || ((kotlin.math.abs(a - b) == 1) == (joint == 1))

    /** The merged hint + entered grid (pencil marks ignored). */
    fun grid(hints: Array<IntArray>, userValues: Map<String, Int>): Array<IntArray> =
        UnequalSudokuEngine.grid(hints, userValues)

    /** Pairs broken by two filled cells. */
    fun brokenJoints(grid: Array<IntArray>, joints: UnequalSudokuEngine.Signs): Set<Gap> {
        val broken = mutableSetOf<Gap>()
        val n = grid.size
        for (r in 0 until n) {
            for (c in 0 until n) {
                if (c < n - 1 && !jointHolds(joints.right[r][c], grid[r][c], grid[r][c + 1])) broken.add(Gap(true, r, c))
                if (r < n - 1 && !jointHolds(joints.down[r][c], grid[r][c], grid[r + 1][c])) broken.add(Gap(false, r, c))
            }
        }
        return broken
    }

    fun findBrokenJoints(puzzle: Puzzle, userValues: Map<String, Int>): Set<Gap> =
        brokenJoints(grid(parseHints(puzzle), userValues), parseJoints(puzzle))

    /** Conflicting cells: row/column repeats plus both cells of every broken pair. */
    fun findConflicts(puzzle: Puzzle, userValues: Map<String, Int>): Set<String> =
        SudokuEngine.findConflicts(asBoxless(puzzle), userValues) +
            UnequalSudokuEngine.cellsOf(findBrokenJoints(puzzle, userValues))

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject =
        SudokuEngine.extractAnswer(asBoxless(puzzle), userValues)

    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double =
        SudokuEngine.computeProgress(asBoxless(puzzle), userValues)

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> =
        SudokuEngine.restoreUserValues(asBoxless(puzzle), answer)

    /** All N x N cells filled, no repeats, every pair right. */
    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val g = grid(parseHints(puzzle), userValues)
        if (g.any { row -> row.any { it == 0 } }) return false
        return findConflicts(puzzle, userValues).isEmpty()
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? =
        SudokuEngine.matchesSolution(asBoxless(puzzle), userValues)
}
