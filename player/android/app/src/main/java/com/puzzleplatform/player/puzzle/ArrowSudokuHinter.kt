package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonObject

/**
 * Offline hints for arrow sudoku (type 72): the shared [UnitHinter] ladder over the
 * standard 9x9 geometry with the canon's arrows, the port of
 * player/solver/src/plugins/arrow-sudoku/board.ts. Cell ids are `row * 9 + col`, as sudoku.
 */
object ArrowSudokuHinter {

    private const val N = ArrowSudokuEngine.SIZE

    fun geometry(canon: JsonObject): UnitHinter.Geometry =
        SudokuHinter.GEOMETRY.withArrows(
            ArrowSudokuEngine.parseArrows(canon).map { arrow -> arrow.map { (r, c) -> r * N + c } },
        )

    /** Givens win; otherwise the player's entry keyed "col,row" ("n:" notes ignored). */
    private fun board(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Board {
        val grid = ArrowSudokuEngine.grid(ArrowSudokuEngine.parseHints(puzzle), userValues)
        val values = IntArray(N * N) { id -> grid[id / N][id % N] }
        return UnitHinter.Board.build(geometry(puzzle.canonRepr), values)
    }

    /** The next answer cell (see [UnitHinter.nextPlacement]), or null when the ladder runs dry. */
    fun nextPlacement(puzzle: Puzzle, userValues: Map<String, Int>): UnitHinter.Step? =
        UnitHinter.nextPlacement(board(puzzle, userValues))
}
