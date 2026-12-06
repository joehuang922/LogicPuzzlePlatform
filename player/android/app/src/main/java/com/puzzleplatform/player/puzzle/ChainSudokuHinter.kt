package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle

/**
 * Offline hints for chain sudoku (type 53): the shared [UnitHinter] ladder over a boxless
 * N x N geometry whose box units are the chains, the port of
 * player/solver/src/plugins/chain-sudoku/board.ts (chainGeometry). Units: N rows, N
 * columns, then the chains of N cells in [ChainSudokuEngine.chains] order. Cell ids are
 * `row * N + col`.
 */
object ChainSudokuHinter {

    fun geometry(links: ChainSudokuEngine.Links, n: Int): UnitHinter.Geometry {
        val units = buildList {
            for (r in 0 until n) add(IntArray(n) { c -> r * n + c })
            for (c in 0 until n) add(IntArray(n) { r -> r * n + c })
            ChainSudokuEngine.chains(links, n).filter { it.cells.size == n }.forEach { add(it.cells.toIntArray()) }
        }
        return UnitHinter.Geometry(
            size = n * n,
            units = units,
            kinds = List(units.size) { u ->
                if (u < n) UnitHinter.Kind.ROW else if (u < 2 * n) UnitHinter.Kind.COL else UnitHinter.Kind.BOX
            },
            key = { id -> SudokuHinter.cellKey(id, n) },
            cellLabel = { id -> SudokuHinter.cellLabel(id, n) },
            unitLabel = { u ->
                when {
                    u < n -> "row ${u + 1}"
                    u < 2 * n -> "column ${u - n + 1}"
                    else -> "chain ${u - 2 * n + 1}"
                }
            },
        )
    }

    /** Givens win; otherwise the player's entry keyed "col,row" ("n:" notes ignored). */
    private fun board(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Board {
        val n = ChainSudokuEngine.size(puzzle)
        val grid = ChainSudokuEngine.grid(ChainSudokuEngine.parseHints(puzzle), userValues)
        val values = IntArray(n * n) { id -> grid[id / n][id % n] }
        return UnitHinter.Board.build(geometry(ChainSudokuEngine.parseLinks(puzzle), n), values)
    }

    /** The shallowest rung that fires on the player's board, or null. */
    fun nextHint(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextHint(board(puzzle, userValues))

    /** The next answer cell (see [UnitHinter.nextPlacement]), or null when the ladder runs dry. */
    fun nextPlacement(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextPlacement(board(puzzle, userValues))
}
