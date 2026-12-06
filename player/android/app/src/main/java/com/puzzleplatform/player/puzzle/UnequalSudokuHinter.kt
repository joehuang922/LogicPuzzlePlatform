package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle

/**
 * Offline hints for unequal sudoku (type 29): the shared [UnitHinter] ladder over the
 * board's sudoku geometry (N x N, boxed or boxless) with the canon's signs, the port of
 * player/solver/src/plugins/unequal-sudoku/board.ts. The signs add the inequality rung and
 * bound the contradiction rung's trials. Cell ids are `row * N + col`, as sudoku.
 */
object UnequalSudokuHinter {

    /** The board's sudoku geometry with each sign as a (smaller, larger) cell pair. */
    fun geometry(
        signs: UnequalSudokuEngine.Signs,
        dims: SudokuEngine.Dims = SudokuEngine.Dims(),
    ): UnitHinter.Geometry {
        val n = dims.size
        val less = mutableListOf<Pair<Int, Int>>()
        fun add(a: Int, b: Int, sign: Int) {
            if (sign == 1) less += a to b else if (sign == 2) less += b to a
        }
        for (r in 0 until n) {
            for (c in 0 until n) {
                val id = r * n + c
                if (c < n - 1) add(id, id + 1, signs.right[r][c])
                if (r < n - 1) add(id, id + n, signs.down[r][c])
            }
        }
        return SudokuHinter.geometry(dims).withSigns(less)
    }

    /** Givens win; otherwise the player's entry keyed "col,row" ("n:" notes ignored). */
    private fun board(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Board {
        val dims = UnequalSudokuEngine.dims(puzzle)
        val n = dims.size
        val grid = UnequalSudokuEngine.grid(UnequalSudokuEngine.parseHints(puzzle), userValues)
        val values = IntArray(n * n) { id -> grid[id / n][id % n] }
        return UnitHinter.Board.build(geometry(UnequalSudokuEngine.parseSigns(puzzle), dims), values)
    }

    /** The shallowest rung that fires on the player's board, or null. */
    fun nextHint(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextHint(board(puzzle, userValues))

    /** The next answer cell (see [UnitHinter.nextPlacement]), or null when the ladder runs dry. */
    fun nextPlacement(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextPlacement(board(puzzle, userValues))
}
