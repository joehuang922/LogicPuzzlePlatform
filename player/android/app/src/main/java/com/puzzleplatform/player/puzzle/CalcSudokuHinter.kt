package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle

/**
 * Offline hints for calc sudoku (type 66): the shared [UnitHinter] ladder over the
 * board's sudoku geometry with its signs (inequality rung) and its sums and differences
 * (arithmetic rung), the port of player/solver/src/plugins/calc-sudoku/board.ts. Cell
 * ids are `row * N + col`.
 */
object CalcSudokuHinter {

    /** The geometry with signs as (smaller, larger) pairs and numbers as (a, b, k), in the TS order. */
    fun geometry(
        signs: UnequalSudokuEngine.Signs,
        nums: UnequalSudokuEngine.Signs,
        dims: SudokuEngine.Dims = SudokuEngine.Dims(),
    ): UnitHinter.Geometry {
        val n = dims.size
        val less = mutableListOf<Pair<Int, Int>>()
        val sums = mutableListOf<Triple<Int, Int, Int>>()
        val diffs = mutableListOf<Triple<Int, Int, Int>>()
        fun add(a: Int, b: Int, sign: Int, num: Int) {
            if (sign == 1) less += a to b else if (sign == 2) less += b to a
            if (num > 0) sums += Triple(a, b, num) else if (num < 0) diffs += Triple(a, b, -num)
        }
        for (r in 0 until n) {
            for (c in 0 until n) {
                val id = r * n + c
                if (c < n - 1) add(id, id + 1, signs.right[r][c], nums.right[r][c])
                if (r < n - 1) add(id, id + n, signs.down[r][c], nums.down[r][c])
            }
        }
        return SudokuHinter.geometry(dims).withSigns(less).withArithmetic(sums, diffs)
    }

    /** Givens win; otherwise the player's entry keyed "col,row" ("n:" notes ignored). */
    private fun board(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Board {
        val dims = CalcSudokuEngine.dims(puzzle)
        val n = dims.size
        val grid = CalcSudokuEngine.grid(CalcSudokuEngine.parseHints(puzzle), userValues)
        val values = IntArray(n * n) { id -> grid[id / n][id % n] }
        val geo = geometry(CalcSudokuEngine.parseSigns(puzzle), CalcSudokuEngine.parseNumbers(puzzle), dims)
        return UnitHinter.Board.build(geo, values)
    }

    /** The shallowest rung that fires on the player's board, or null. */
    fun nextHint(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextHint(board(puzzle, userValues))

    /** The next answer cell (see [UnitHinter.nextPlacement]), or null when the ladder runs dry. */
    fun nextPlacement(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextPlacement(board(puzzle, userValues))
}
