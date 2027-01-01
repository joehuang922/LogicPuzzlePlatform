package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.CountryRoadEngine.Board
import com.puzzleplatform.player.puzzle.CountryRoadEngine.Loop
import kotlinx.serialization.json.JsonObject

/**
 * Dotchi Loop (puzzle type 77). Ports frontend/src/components/dotchiLoopRules.ts, the extractor
 * (frontend/src/extractors/dotchiLoop.ts) and progress (frontend/src/progress/dotchiLoop.ts).
 *
 * canonRepr: Country Road's { cells, grids: { h, v } } with circles in the cells: 0 none, 1
 * white (on the loop), 2 black (off it). The board is a [CountryRoadEngine.Board].
 *
 * userValues and answer are Country Road's too: "h:r,c" / "v:r,c" loop segments and "m:r,c"
 * marks (1 ×, 2 •) riding the shared shade/mark tap cycle, on cells without a circle only;
 * answer { edges: { h, v }, marks }.
 */
object DotchiLoopEngine : ShadeMarkEngine {
    override val puzzleType: Int = 77

    const val WHITE = 1
    const val BLACK = 2

    override fun cellKey(col: Int, row: Int): String = CountryRoadEngine.cellKey(col, row)

    /** A cell with a circle takes no mark: the circle says whether the loop comes there. */
    override fun shadeGroup(puzzle: Puzzle, col: Int, row: Int): ShadeGroup? =
        if (parseBoard(puzzle).number(row, col) == 0) ShadeGroup(listOf(col to row)) else null

    fun parseBoard(puzzle: Puzzle): Board = CountryRoadEngine.parseBoard(puzzle)

    fun cellsWith(board: Board, value: Int): List<Pair<Int, Int>> = buildList {
        for (r in 0 until board.rows) for (c in 0 until board.cols) if (board.number(r, c) == value) add(r to c)
    }

    /** The white circles the loop passes through in one room, and whether it goes straight on each. */
    private class Passed {
        val cells = mutableListOf<Pair<Int, Int>>()
        val straight = mutableListOf<Boolean>()
        val mixed: Boolean get() = true in straight && false in straight
    }

    private fun passed(board: Board, loop: Loop): List<Passed> {
        val (ids, count) = CountryRoadEngine.rooms(board)
        val deg = CountryRoadEngine.degrees(board.rows, board.cols, loop)
        val rooms = List(count) { Passed() }
        for ((r, c) in cellsWith(board, WHITE)) {
            if (deg[r][c] != 2) continue
            val across = (loop.h[r].getOrNull(c - 1) ?: 0) + (loop.h[r].getOrNull(c) ?: 0)
            rooms[ids[r][c]].cells.add(r to c)
            rooms[ids[r][c]].straight.add(across != 1)
        }
        return rooms
    }

    /**
     * One loop through every white circle and no black one, all straight or all turning in a
     * room (web: validateDotchiLoop).
     */
    fun solved(board: Board, loop: Loop): Boolean {
        if (!CountryRoadEngine.isSingleLoop(board.rows, board.cols, loop)) return false
        val deg = CountryRoadEngine.degrees(board.rows, board.cols, loop)
        return cellsWith(board, WHITE).all { (r, c) -> deg[r][c] == 2 } &&
            cellsWith(board, BLACK).all { (r, c) -> deg[r][c] == 0 } &&
            passed(board, loop).none { it.mixed }
    }

    /** What the drawing already breaks: circles, and segments as their value keys (web: Broken). */
    data class Broken(val circles: Set<Pair<Int, Int>>, val segments: Set<String>)

    /**
     * The white circles passed in a room where the loop goes straight on one and turns on
     * another, black circles on the loop, branches, and a closed loop that leaves out a white
     * circle or another segment (web: brokenClues).
     */
    fun brokenClues(board: Board, userValues: Map<String, Int>): Broken {
        val loop = CountryRoadEngine.loop(board.rows, board.cols, userValues)
        val deg = CountryRoadEngine.degrees(board.rows, board.cols, loop)
        val mixed = passed(board, loop).filter { it.mixed }.flatMap { it.cells }
        val crossed = cellsWith(board, BLACK).filter { (r, c) -> deg[r][c] > 0 }
        val whites = cellsWith(board, WHITE)
        return Broken(
            (mixed + crossed).toSet(),
            CountryRoadEngine.brokenSegments(board.rows, board.cols, loop) { cells, _ -> cells.containsAll(whites) },
        )
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject =
        CountryRoadEngine.extractAnswer(puzzle, userValues)

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> =
        CountryRoadEngine.restoreUserValues(puzzle, answer)

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? =
        CountryRoadEngine.matchesSolution(puzzle, userValues)

    /** White circles the loop passes through, over all of them (web: dotchiLoopProgress). */
    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val board = parseBoard(puzzle)
        val whites = cellsWith(board, WHITE).size
        if (whites == 0) return 0.0
        val loop = CountryRoadEngine.loop(board.rows, board.cols, userValues)
        return passed(board, loop).sumOf { it.cells.size }.toDouble() / whites * 100.0
    }

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val board = parseBoard(puzzle)
        return solved(board, CountryRoadEngine.loop(board.rows, board.cols, userValues))
    }
}
