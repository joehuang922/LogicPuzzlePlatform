package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle

/**
 * Offline hints for unequal sudoku (type 29): the shared [UnitHinter] ladder over the 9x9
 * sudoku geometry with the canon's signs, the port of
 * player/solver/src/plugins/unequal-sudoku/board.ts. The signs add the inequality rung and
 * bound the contradiction rung's trials. Cell ids are `row * 9 + col`, as sudoku.
 */
object UnequalSudokuHinter {

    private const val N = UnequalSudokuEngine.SIZE

    /** Sudoku's 9x9 geometry with each sign as a (smaller, larger) cell pair. */
    fun geometry(signs: UnequalSudokuEngine.Signs): UnitHinter.Geometry {
        val less = mutableListOf<Pair<Int, Int>>()
        fun add(a: Int, b: Int, sign: Int) {
            if (sign == 1) less += a to b else if (sign == 2) less += b to a
        }
        for (r in 0 until N) {
            for (c in 0 until N) {
                val id = r * N + c
                if (c < N - 1) add(id, id + 1, signs.right[r][c])
                if (r < N - 1) add(id, id + N, signs.down[r][c])
            }
        }
        return SudokuHinter.GEOMETRY.withSigns(less)
    }

    /** Givens win; otherwise the player's entry keyed "col,row" ("n:" notes ignored). */
    private fun board(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Board {
        val grid = UnequalSudokuEngine.grid(UnequalSudokuEngine.parseHints(puzzle), userValues)
        val values = IntArray(N * N) { id -> grid[id / N][id % N] }
        return UnitHinter.Board.build(geometry(UnequalSudokuEngine.parseSigns(puzzle)), values)
    }

    /** The shallowest rung that fires on the player's board, or null. */
    fun nextHint(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextHint(board(puzzle, userValues))

    /** The next answer cell (see [UnitHinter.nextPlacement]), or null when the ladder runs dry. */
    fun nextPlacement(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextPlacement(board(puzzle, userValues))
}
