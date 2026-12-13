package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonObject

/**
 * Diagonal sudoku (対角線数独, puzzle type 63). Ports:
 *  - answer extraction from frontend/src/extractors/diagonalSudoku.ts
 *  - progress from frontend/src/progress/diagonalSudoku.ts
 *  - conflict/completion logic from frontend/src/components/sudokuRules.ts with
 *    `diagonals` set (frontend/src/components/diagonalSudokuRules.ts)
 *
 * canonRepr: { hints: number[][] } — a 9x9 with 3x3 boxes whose two main diagonals,
 * (i, i) and (i, 8 - i), also hold 1-9 once each. The diagonals come with the type.
 * answer: { hints, notes } exactly as sudoku's.
 *
 * The answer, progress, saved-answer restore and on-track check only read `hints`, so
 * they are [SudokuEngine]'s (same "col,row" digits and "n:col,row:digit" notes).
 */
object DiagonalSudokuEngine : PuzzleEngine {
    override val puzzleType: Int = 63

    const val SIZE = 9

    fun parseHints(puzzle: Puzzle): Array<IntArray> = SudokuEngine.parseHints(puzzle)

    /** Is (row, col) on a main diagonal? */
    fun onDiagonal(row: Int, col: Int): Boolean = row == col || row + col == SIZE - 1

    /** The 29 units as (row, col) lists: rows, columns, boxes, then both diagonals. */
    val units: List<List<Pair<Int, Int>>> = buildList {
        for (i in 0 until SIZE) add(List(SIZE) { i to it })
        for (i in 0 until SIZE) add(List(SIZE) { it to i })
        for (b in 0 until SIZE) add(List(SIZE) { k -> (b / 3 * 3 + k / 3) to (b % 3 * 3 + k % 3) })
        add(List(SIZE) { it to it })
        add(List(SIZE) { it to (SIZE - 1 - it) })
    }

    /** The merged hint + entered grid (pencil marks ignored). */
    fun grid(hints: Array<IntArray>, userValues: Map<String, Int>): Array<IntArray> =
        Array(SIZE) { row ->
            IntArray(SIZE) { col ->
                val hint = hints.getOrNull(row)?.getOrNull(col) ?: 0
                if (hint > 0) hint else (userValues["$col,$row"] ?: 0).coerceIn(0, 9)
            }
        }

    /** Cells ("col,row") whose digit repeats in a row, column, box or diagonal. */
    fun conflicts(grid: Array<IntArray>): Set<String> {
        val conflicts = mutableSetOf<String>()
        for (unit in units) {
            unit.filter { (r, c) -> grid[r][c] != 0 }
                .groupBy { (r, c) -> grid[r][c] }
                .values.filter { it.size > 1 }
                .forEach { group -> group.forEach { (r, c) -> conflicts.add("$c,$r") } }
        }
        return conflicts
    }

    fun findConflicts(puzzle: Puzzle, userValues: Map<String, Int>): Set<String> =
        conflicts(grid(parseHints(puzzle), userValues))

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject =
        SudokuEngine.extractAnswer(puzzle, userValues)

    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double =
        SudokuEngine.computeProgress(puzzle, userValues)

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> =
        SudokuEngine.restoreUserValues(puzzle, answer)

    /** All 81 cells filled and no row, column, box or diagonal repeats a digit. */
    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val g = grid(parseHints(puzzle), userValues)
        if (g.any { row -> row.any { it == 0 } }) return false
        return conflicts(g).isEmpty()
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? =
        SudokuEngine.matchesSolution(puzzle, userValues)
}
