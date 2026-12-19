package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap
import kotlinx.serialization.json.JsonObject

/**
 * Diff-1 sudoku (一差ナンプレ, puzzle type 67). Ports:
 *  - answer extraction from frontend/src/extractors/diffOneSudoku.ts
 *  - progress from frontend/src/progress/diffOneSudoku.ts
 *  - conflict/completion logic from frontend/src/components/diffOneSudokuRules.ts
 *
 * canonRepr: { hints, right, down } — the standard 9x9 with 3x3 boxes. right 9x8 / down
 * 8x9: 1 = a double line between (r,c) and its right / lower neighbour, 0 = none. Cells
 * across a double line differ by exactly 1; every other neighbouring pair by 2 or more
 * (joint sudoku's pair rule, [JointSudokuEngine.jointHolds], on the boxed board).
 * answer: { hints, notes } exactly as sudoku's.
 *
 * The answer, progress, saved-answer restore and on-track check only read `hints`, so
 * they are [SudokuEngine]'s. On top of the row/column/box repeats, a pair whose two
 * filled cells break it is a conflict, for both cells and the edge.
 */
object DiffOneSudokuEngine : PuzzleEngine {
    override val puzzleType: Int = 67

    const val SIZE = 9

    fun parseHints(puzzle: Puzzle): Array<IntArray> = SudokuEngine.parseHints(puzzle)

    /** The puzzle's double lines, right 9x8 and down 8x9, as 0/1. */
    fun parseLines(puzzle: Puzzle): UnequalSudokuEngine.Signs = parseLines(puzzle.canonRepr)

    fun parseLines(canon: JsonObject): UnequalSudokuEngine.Signs {
        fun read(key: String, rows: Int, cols: Int) =
            UnequalSudokuEngine.parseGrid(canon[key], rows, cols).map { row -> row.map { if (it == 1) 1 else 0 }.toIntArray() }
                .toTypedArray()
        return UnequalSudokuEngine.Signs(right = read("right", SIZE, SIZE - 1), down = read("down", SIZE - 1, SIZE))
    }

    /** The merged hint + entered grid (pencil marks ignored). */
    fun grid(hints: Array<IntArray>, userValues: Map<String, Int>): Array<IntArray> =
        UnequalSudokuEngine.grid(hints, userValues)

    /** Edges whose two filled cells break their pair. */
    fun brokenLines(grid: Array<IntArray>, lines: UnequalSudokuEngine.Signs): Set<Gap> =
        JointSudokuEngine.brokenJoints(grid, lines)

    fun findBrokenLines(puzzle: Puzzle, userValues: Map<String, Int>): Set<Gap> =
        brokenLines(grid(parseHints(puzzle), userValues), parseLines(puzzle))

    /** Conflicting cells: row/column/box repeats plus both cells of every broken pair. */
    fun findConflicts(puzzle: Puzzle, userValues: Map<String, Int>): Set<String> =
        SudokuEngine.findConflicts(puzzle, userValues) + UnequalSudokuEngine.cellsOf(findBrokenLines(puzzle, userValues))

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject =
        SudokuEngine.extractAnswer(puzzle, userValues)

    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double =
        SudokuEngine.computeProgress(puzzle, userValues)

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> =
        SudokuEngine.restoreUserValues(puzzle, answer)

    /** All 81 cells filled, no repeats, every pair right. */
    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val g = grid(parseHints(puzzle), userValues)
        if (g.any { row -> row.any { it == 0 } }) return false
        return findConflicts(puzzle, userValues).isEmpty()
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? =
        SudokuEngine.matchesSolution(puzzle, userValues)
}
