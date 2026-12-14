package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle

/**
 * Offline hints for joint sudoku (type 64): the shared [UnitHinter] ladder over the
 * boxless N x N geometry with every neighbour pair joined (consecutive) or apart (not),
 * the port of player/solver/src/plugins/joint-sudoku/board.ts. The pairs add the joint
 * rung and bound the contradiction rung's trials. Cell ids are `row * N + col`.
 */
object JointSudokuHinter {

    /** The boxless geometry with the joints and the apart pairs, in the TS order. */
    fun geometry(joints: UnequalSudokuEngine.Signs, n: Int): UnitHinter.Geometry {
        val joined = mutableListOf<Pair<Int, Int>>()
        val apart = mutableListOf<Pair<Int, Int>>()
        for (r in 0 until n) {
            for (c in 0 until n) {
                val id = r * n + c
                if (c < n - 1) (if (joints.right[r][c] == 1) joined else apart) += id to id + 1
                if (r < n - 1) (if (joints.down[r][c] == 1) joined else apart) += id to id + n
            }
        }
        return SudokuHinter.geometry(SudokuEngine.Dims.boxless(n)).withJoints(joined, apart)
    }

    /** Givens win; otherwise the player's entry keyed "col,row" ("n:" notes ignored). */
    private fun board(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Board {
        val n = JointSudokuEngine.size(puzzle)
        val grid = JointSudokuEngine.grid(JointSudokuEngine.parseHints(puzzle), userValues)
        val values = IntArray(n * n) { id -> grid[id / n][id % n] }
        return UnitHinter.Board.build(geometry(JointSudokuEngine.parseJoints(puzzle), n), values)
    }

    /** The shallowest rung that fires on the player's board, or null. */
    fun nextHint(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextHint(board(puzzle, userValues))

    /** The next answer cell (see [UnitHinter.nextPlacement]), or null when the ladder runs dry. */
    fun nextPlacement(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextPlacement(board(puzzle, userValues))
}
