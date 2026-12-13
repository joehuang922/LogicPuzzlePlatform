package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle

/**
 * Offline hints for diagonal sudoku (type 63): the shared [UnitHinter] ladder over the
 * 9x9 geometry plus the two main diagonals, the port of
 * player/solver/src/plugins/diagonal-sudoku/board.ts. Units: 9 rows, 9 columns, 9 boxes,
 * the main diagonal, the anti-diagonal. Cell ids are `row * 9 + col`, as sudoku.
 */
object DiagonalSudokuHinter {

    private const val N = DiagonalSudokuEngine.SIZE

    val geometry: UnitHinter.Geometry by lazy {
        val units = DiagonalSudokuEngine.units.map { unit -> unit.map { (r, c) -> r * N + c }.toIntArray() }
        UnitHinter.Geometry(
            size = N * N,
            units = units,
            kinds = List(units.size) { u ->
                when {
                    u < N -> UnitHinter.Kind.ROW
                    u < 2 * N -> UnitHinter.Kind.COL
                    u < 3 * N -> UnitHinter.Kind.BOX
                    else -> UnitHinter.Kind.DIAG
                }
            },
            key = { id -> SudokuHinter.cellKey(id) },
            cellLabel = { id -> SudokuHinter.cellLabel(id) },
            unitLabel = { u ->
                when {
                    u < N -> "row ${u + 1}"
                    u < 2 * N -> "column ${u - N + 1}"
                    u < 3 * N -> "box ${u - 2 * N + 1}"
                    u == 3 * N -> "the main diagonal"
                    else -> "the anti-diagonal"
                }
            },
        )
    }

    /** Givens win; otherwise the player's entry keyed "col,row" ("n:" notes ignored). */
    private fun board(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Board {
        val grid = DiagonalSudokuEngine.grid(DiagonalSudokuEngine.parseHints(puzzle), userValues)
        return UnitHinter.Board.build(geometry, IntArray(N * N) { id -> grid[id / N][id % N] })
    }

    /** The shallowest rung that fires on the player's board, or null. */
    fun nextHint(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextHint(board(puzzle, userValues))

    /** The next answer cell (see [UnitHinter.nextPlacement]), or null when the ladder runs dry. */
    fun nextPlacement(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextPlacement(board(puzzle, userValues))
}
