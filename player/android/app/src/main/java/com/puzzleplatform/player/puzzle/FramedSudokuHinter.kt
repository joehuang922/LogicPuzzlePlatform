package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonObject

/**
 * Offline hints for framed sudoku (type 65): the shared [UnitHinter] ladder over the
 * standard 9x9 geometry with the canon's summed cages, the port of
 * player/solver/src/plugins/framed-sudoku/board.ts. Cages without a sum (mid-edit) add
 * nothing. Cell ids are `row * 9 + col`, as sudoku.
 */
object FramedSudokuHinter {

    private const val N = FramedSudokuEngine.SIZE

    fun geometry(canon: JsonObject): UnitHinter.Geometry =
        SudokuHinter.GEOMETRY.withCages(
            FramedSudokuEngine.cages(canon).filter { it.sum > 0 }
                .map { cage -> cage.cells.map { (r, c) -> r * N + c } to cage.sum },
        )

    /** Givens win; otherwise the player's entry keyed "col,row" ("n:" notes ignored). */
    private fun board(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Board {
        val grid = FramedSudokuEngine.grid(FramedSudokuEngine.parseHints(puzzle), userValues)
        val values = IntArray(N * N) { id -> grid[id / N][id % N] }
        return UnitHinter.Board.build(geometry(puzzle.canonRepr), values)
    }

    /** The shallowest rung that fires on the player's board, or null. */
    fun nextHint(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextHint(board(puzzle, userValues))

    /** The next answer cell (see [UnitHinter.nextPlacement]), or null when the ladder runs dry. */
    fun nextPlacement(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextPlacement(board(puzzle, userValues))
}
