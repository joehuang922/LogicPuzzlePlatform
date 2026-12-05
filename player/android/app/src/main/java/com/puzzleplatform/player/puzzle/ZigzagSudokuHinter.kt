package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle

/**
 * Offline hints for zigzag sudoku (type 52): the shared [UnitHinter] ladder over a 9x9
 * geometry whose box units are the canon's rooms, the port of
 * player/solver/src/plugins/zigzag-sudoku/board.ts. Units: 9 rows, 9 columns, then the
 * rooms in [ZigzagSudokuEngine.rooms] order. Cell ids are `row * 9 + col`, as sudoku.
 */
object ZigzagSudokuHinter {

    private const val N = ZigzagSudokuEngine.SIZE

    fun geometry(walls: ZigzagSudokuEngine.Walls): UnitHinter.Geometry {
        val room = ZigzagSudokuEngine.rooms(walls)
        val rooms = (0 until N * N).groupBy { id -> room[id / N][id % N] }.toSortedMap().values
            .map { it.toIntArray() }
        val units = buildList {
            for (r in 0 until N) add(IntArray(N) { c -> r * N + c })
            for (c in 0 until N) add(IntArray(N) { r -> r * N + c })
            addAll(rooms)
        }
        return UnitHinter.Geometry(
            size = N * N,
            units = units,
            kinds = List(units.size) { u ->
                if (u < N) UnitHinter.Kind.ROW else if (u < 2 * N) UnitHinter.Kind.COL else UnitHinter.Kind.BOX
            },
            key = { id -> SudokuHinter.cellKey(id) },
            cellLabel = { id -> SudokuHinter.cellLabel(id) },
            unitLabel = { u ->
                when {
                    u < N -> "row ${u + 1}"
                    u < 2 * N -> "column ${u - N + 1}"
                    else -> "room ${u - 2 * N + 1}"
                }
            },
        )
    }

    /** Givens win; otherwise the player's entry keyed "col,row" ("n:" notes ignored). */
    private fun board(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Board {
        val grid = ZigzagSudokuEngine.grid(ZigzagSudokuEngine.parseHints(puzzle), userValues)
        val values = IntArray(N * N) { id -> grid[id / N][id % N] }
        return UnitHinter.Board.build(geometry(ZigzagSudokuEngine.parseWalls(puzzle)), values)
    }

    /** The shallowest rung that fires on the player's board, or null. */
    fun nextHint(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextHint(board(puzzle, userValues))

    /** The next answer cell (see [UnitHinter.nextPlacement]), or null when the ladder runs dry. */
    fun nextPlacement(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextPlacement(board(puzzle, userValues))
}
