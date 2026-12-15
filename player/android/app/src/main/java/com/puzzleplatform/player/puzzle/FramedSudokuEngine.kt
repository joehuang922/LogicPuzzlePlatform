package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonObject

/**
 * Framed sudoku (フレーム数独, puzzle type 65). Ports:
 *  - answer extraction from frontend/src/extractors/framedSudoku.ts
 *  - progress from frontend/src/progress/framedSudoku.ts
 *  - conflict/completion logic from frontend/src/components/SudokuBoard.tsx with the
 *    cages of frontend/src/components/framedSudokuRules.ts
 *
 * canonRepr: { hints: number[][], sums: number[][], edges: { h: number[][], v: number[][] } }
 *   - hints 9x9 (0 = empty); a standard sudoku with 3x3 boxes.
 *   - edges: cage walls, h 8x9 (1 = wall between (r,c) and (r+1,c)), v 9x8 (1 = wall
 *     between (r,c) and (r,c+1)); the cells they join are a cage (frame).
 *   - sums 9x9: a cage's sum on its first cell in reading order, 0 elsewhere.
 * A cage's digits add up to its sum. Unlike killer sudoku they may repeat where the cells
 * share no row, column or box.
 * answer: { hints, notes } exactly as sudoku's.
 */
object FramedSudokuEngine : PuzzleEngine {
    override val puzzleType: Int = 65

    const val SIZE = 9

    /** A cage: its cells as (row, col) in reading order, its sum (0 = none yet) and first cell. */
    data class Cage(val cells: List<Pair<Int, Int>>, val sum: Int) {
        val head: Pair<Int, Int> get() = cells.first()
    }

    fun parseHints(puzzle: Puzzle): Array<IntArray> = SudokuEngine.parseHints(puzzle)

    fun parseWalls(canon: JsonObject): ZigzagSudokuEngine.Walls = ZigzagSudokuEngine.parseWalls(canon)

    fun parseSums(canon: JsonObject): Array<IntArray> = UnequalSudokuEngine.parseGrid(canon["sums"], SIZE, SIZE)
        .map { row -> row.map { it.coerceAtLeast(0) }.toIntArray() }.toTypedArray()

    /**
     * Every cage, in reading order of its first cell (the web framedCageList): its sum is
     * the one on its first cell or, mid-edit, the first one found in it.
     */
    fun cages(walls: ZigzagSudokuEngine.Walls, sums: Array<IntArray>): List<Cage> {
        val ids = ZigzagSudokuEngine.rooms(walls)
        val cells = sortedMapOf<Int, MutableList<Pair<Int, Int>>>()
        val sumOf = HashMap<Int, Int>()
        for (r in 0 until SIZE) for (c in 0 until SIZE) {
            val k = ids[r][c]
            cells.getOrPut(k) { mutableListOf() }.add(r to c)
            val s = sums.getOrNull(r)?.getOrNull(c) ?: 0
            if (s > 0 && (sumOf[k] ?: 0) == 0) sumOf[k] = s
        }
        return cells.map { (k, list) -> Cage(list, sumOf[k] ?: 0) }
    }

    fun cages(canon: JsonObject): List<Cage> = cages(parseWalls(canon), parseSums(canon))

    /** A board's cage walls and sums, with the cages they make (what the board draws). */
    class Frames(val walls: ZigzagSudokuEngine.Walls, val sums: Array<IntArray>) {
        /** Each cell's cage index, `[row][col]`. */
        val cageId: Array<IntArray> by lazy { ZigzagSudokuEngine.rooms(walls) }
        val cages: List<Cage> by lazy { cages(walls, sums) }
    }

    fun frames(canon: JsonObject): Frames = Frames(parseWalls(canon), parseSums(canon))

    /** The merged hint + entered grid (pencil marks ignored). */
    fun grid(hints: Array<IntArray>, userValues: Map<String, Int>): Array<IntArray> =
        ZigzagSudokuEngine.grid(hints, userValues)

    /**
     * Cages the grid already breaks (the web brokenCages): a full cage whose digits miss
     * its sum, or one whose filled digits plus 1 per empty cell exceed it. Returns the
     * broken cages' filled cells ("col,row") and their heads.
     */
    fun brokenCages(cages: List<Cage>, grid: Array<IntArray>): Pair<Set<String>, Set<String>> {
        val cells = mutableSetOf<String>()
        val heads = mutableSetOf<String>()
        for (cage in cages) {
            if (cage.sum <= 0) continue
            var total = 0
            var empty = 0
            for ((r, c) in cage.cells) {
                val v = grid[r][c]
                if (v > 0) total += v else empty++
            }
            val broken = if (empty == 0) total != cage.sum else total + empty > cage.sum
            if (broken) {
                heads.add("${cage.head.second},${cage.head.first}")
                for ((r, c) in cage.cells) if (grid[r][c] > 0) cells.add("$c,$r")
            }
        }
        return cells to heads
    }

    private val BOXES by lazy { ZigzagSudokuEngine.rooms(ZigzagSudokuEngine.Walls.boxes()) }

    /** Cells ("col,row") whose digit repeats in a row, column or box, or that sit in a broken cage. */
    fun conflicts(grid: Array<IntArray>, cages: List<Cage>): Set<String> =
        ZigzagSudokuEngine.conflicts(grid, BOXES) + brokenCages(cages, grid).first

    fun findConflicts(puzzle: Puzzle, userValues: Map<String, Int>): Set<String> =
        conflicts(grid(parseHints(puzzle), userValues), cages(puzzle.canonRepr))

    /** The heads ("col,row") of the cages the player's digits break, to redden their sums. */
    fun brokenHeads(puzzle: Puzzle, userValues: Map<String, Int>): Set<String> =
        brokenCages(cages(puzzle.canonRepr), grid(parseHints(puzzle), userValues)).second

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject =
        SudokuEngine.extractAnswer(puzzle, userValues)

    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double =
        SudokuEngine.computeProgress(puzzle, userValues)

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> =
        SudokuEngine.restoreUserValues(puzzle, answer)

    /** All 81 cells filled, no row, column or box repeats a digit, and every cage meets its sum. */
    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val g = grid(parseHints(puzzle), userValues)
        if (g.any { row -> row.any { it == 0 } }) return false
        return conflicts(g, cages(puzzle.canonRepr)).isEmpty()
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? =
        SudokuEngine.matchesSolution(puzzle, userValues)
}
