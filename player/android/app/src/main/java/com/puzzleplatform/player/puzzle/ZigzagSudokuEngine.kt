package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonObject

/**
 * Zigzag sudoku (ジグザグ数独, puzzle type 52). Ports:
 *  - answer extraction from frontend/src/extractors/zigzagSudoku.ts
 *  - progress from frontend/src/progress/zigzagSudoku.ts
 *  - conflict/completion logic from frontend/src/components/SudokuBoard.tsx with the
 *    rooms of frontend/src/components/zigzagSudokuRules.ts
 *
 * canonRepr: { hints: number[][], edges: { h: number[][], v: number[][] } }
 *   - hints 9x9 (0 = empty); h 8x9 (1 = wall between (r,c) and (r+1,c)), v 9x8
 *     (1 = wall between (r,c) and (r,c+1)). The walls cut the board into nine
 *     irregular 9-cell rooms, which take the place of sudoku's 3x3 boxes.
 * answer: { hints, notes } exactly as sudoku's.
 *
 * The answer, progress, saved-answer restore and on-track check only read `hints`, so
 * they are [SudokuEngine]'s (same "col,row" digits and "n:col,row:digit" notes).
 */
object ZigzagSudokuEngine : PuzzleEngine {
    override val puzzleType: Int = 52

    const val SIZE = 9

    /** The room walls: h 8x9 (under each cell), v 9x8 (right of each cell); 1 = wall. */
    data class Walls(val h: List<List<Int>>, val v: List<List<Int>>) {
        fun hAt(r: Int, c: Int): Boolean = h.getOrNull(r)?.getOrNull(c) == 1
        fun vAt(r: Int, c: Int): Boolean = v.getOrNull(r)?.getOrNull(c) == 1

        companion object {
            /** Walls on the 3x3 box lines: an empty board's valid starting layout. */
            fun boxes(): Walls = Walls(
                h = List(SIZE - 1) { r -> List(SIZE) { if (r % 3 == 2) 1 else 0 } },
                v = List(SIZE) { List(SIZE - 1) { c -> if (c % 3 == 2) 1 else 0 } },
            )
        }
    }

    fun parseHints(puzzle: Puzzle): Array<IntArray> = SudokuEngine.parseHints(puzzle)

    fun parseWalls(puzzle: Puzzle): Walls = parseWalls(puzzle.canonRepr)

    fun parseWalls(canon: JsonObject): Walls {
        val edges = canon["edges"] as? JsonObject
        fun read(key: String, rows: Int, cols: Int) =
            UnequalSudokuEngine.parseGrid(edges?.get(key), rows, cols).map { row -> row.map { if (it == 1) 1 else 0 } }
        return Walls(h = read("h", SIZE - 1, SIZE), v = read("v", SIZE, SIZE - 1))
    }

    /**
     * Room id of every cell, `[row][col]`: cells joined across edges without a wall,
     * numbered in reading order of each room's first cell (the solver's zigzagRooms).
     */
    fun rooms(walls: Walls): Array<IntArray> {
        val room = Array(SIZE) { IntArray(SIZE) { -1 } }
        var next = 0
        for (r in 0 until SIZE) for (c in 0 until SIZE) {
            if (room[r][c] >= 0) continue
            room[r][c] = next
            val stack = ArrayDeque(listOf(r to c))
            while (stack.isNotEmpty()) {
                val (cr, cc) = stack.removeLast()
                val open = listOf(
                    Triple(cr - 1, cc, cr > 0 && !walls.hAt(cr - 1, cc)),
                    Triple(cr + 1, cc, cr < SIZE - 1 && !walls.hAt(cr, cc)),
                    Triple(cr, cc - 1, cc > 0 && !walls.vAt(cr, cc - 1)),
                    Triple(cr, cc + 1, cc < SIZE - 1 && !walls.vAt(cr, cc)),
                )
                for ((nr, nc, passable) in open) {
                    if (passable && room[nr][nc] < 0) {
                        room[nr][nc] = next
                        stack.addLast(nr to nc)
                    }
                }
            }
            next++
        }
        return room
    }

    /** The merged hint + entered grid (pencil marks ignored). */
    fun grid(hints: Array<IntArray>, userValues: Map<String, Int>): Array<IntArray> =
        Array(SIZE) { row ->
            IntArray(SIZE) { col ->
                val hint = hints[row][col]
                if (hint > 0) hint else (userValues["$col,$row"] ?: 0).coerceIn(0, 9)
            }
        }

    /** Cells ("col,row") whose digit repeats in a row, column or room. */
    fun conflicts(grid: Array<IntArray>, rooms: Array<IntArray>): Set<String> {
        val conflicts = mutableSetOf<String>()
        fun check(cells: List<Pair<Int, Int>>) {
            cells.filter { (r, c) -> grid[r][c] != 0 }
                .groupBy { (r, c) -> grid[r][c] }
                .values.filter { it.size > 1 }
                .forEach { group -> group.forEach { (r, c) -> conflicts.add("$c,$r") } }
        }
        for (i in 0 until SIZE) {
            check(List(SIZE) { i to it })
            check(List(SIZE) { it to i })
        }
        val byRoom = (0 until SIZE).flatMap { r -> (0 until SIZE).map { c -> r to c } }.groupBy { (r, c) -> rooms[r][c] }
        byRoom.values.forEach(::check)
        return conflicts
    }

    fun findConflicts(puzzle: Puzzle, userValues: Map<String, Int>): Set<String> =
        conflicts(grid(parseHints(puzzle), userValues), rooms(parseWalls(puzzle)))

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject =
        SudokuEngine.extractAnswer(puzzle, userValues)

    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double =
        SudokuEngine.computeProgress(puzzle, userValues)

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> =
        SudokuEngine.restoreUserValues(puzzle, answer)

    /** All 81 cells filled and no row, column or room repeats a digit. */
    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val g = grid(parseHints(puzzle), userValues)
        if (g.any { row -> row.any { it == 0 } }) return false
        return conflicts(g, rooms(parseWalls(puzzle))).isEmpty()
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? =
        SudokuEngine.matchesSolution(puzzle, userValues)
}
