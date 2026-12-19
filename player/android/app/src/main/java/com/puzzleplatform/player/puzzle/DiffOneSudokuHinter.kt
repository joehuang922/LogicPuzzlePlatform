package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle

/**
 * Offline hints for diff-1 sudoku (type 67): the shared [UnitHinter] ladder over the
 * standard 9x9 boxed geometry with every neighbour pair joined (a double line:
 * consecutive) or apart (not), the port of player/solver/src/plugins/diff-one-sudoku/
 * board.ts. Cell ids are `row * 9 + col`, as sudoku.
 */
object DiffOneSudokuHinter {

    private const val N = DiffOneSudokuEngine.SIZE

    /** The boxed geometry with the double lines and the apart pairs, in the TS order. */
    fun geometry(lines: UnequalSudokuEngine.Signs): UnitHinter.Geometry {
        val joined = mutableListOf<Pair<Int, Int>>()
        val apart = mutableListOf<Pair<Int, Int>>()
        for (r in 0 until N) {
            for (c in 0 until N) {
                val id = r * N + c
                if (c < N - 1) (if (lines.right[r][c] == 1) joined else apart) += id to id + 1
                if (r < N - 1) (if (lines.down[r][c] == 1) joined else apart) += id to id + N
            }
        }
        return SudokuHinter.GEOMETRY.withJoints(joined, apart)
    }

    /** Givens win; otherwise the player's entry keyed "col,row" ("n:" notes ignored). */
    private fun board(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Board {
        val grid = DiffOneSudokuEngine.grid(DiffOneSudokuEngine.parseHints(puzzle), userValues)
        val values = IntArray(N * N) { id -> grid[id / N][id % N] }
        return UnitHinter.Board.build(geometry(DiffOneSudokuEngine.parseLines(puzzle)), values)
    }

    /** The shallowest rung that fires on the player's board, or null. */
    fun nextHint(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextHint(board(puzzle, userValues))

    /** The next answer cell (see [UnitHinter.nextPlacement]), or null when the ladder runs dry. */
    fun nextPlacement(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextPlacement(board(puzzle, userValues))
}
