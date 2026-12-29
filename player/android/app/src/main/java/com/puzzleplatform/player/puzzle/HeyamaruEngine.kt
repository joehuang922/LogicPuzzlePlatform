package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/**
 * Heyamaru (puzzle type 55). Ports frontend/src/components/heyamaruRules.ts (errors,
 * completion, progress), frontend/src/extractors/heyamaru.ts and the restore in
 * renderers/heyamaru.tsx.
 *
 * canonRepr: Heyawake's `{ width, height, rooms: [{ r, c, w, h, clue }] }`, parsed with
 *   [HeyawakeEngine.parseBoard]; a clue is the room's circle total (○ 1, ◎ 2).
 *
 * answer: `{ states: number[][] }`, height x width; 0 = unset, 1 = ○, 2 = ◎, 3 = dot.
 *
 * userValues: "col,row" -> state, unset cells absent, as on the web board. A tap cycles
 * unset -> ○ -> ◎ -> dot -> unset ([nextState]); four states, so not the shared
 * [ShadeCycle].
 */
object HeyamaruEngine : PuzzleEngine {
    override val puzzleType: Int = 55

    const val UNSET = 0
    const val SINGLE = 1
    const val DOUBLE = 2
    const val DOT = 3
    private const val STATE_COUNT = 4

    fun cellKey(col: Int, row: Int): String = "$col,$row"

    fun parseBoard(puzzle: Puzzle): HeyawakeEngine.Board = HeyawakeEngine.parseBoard(puzzle)

    /** The state after a tap: unset -> ○ -> ◎ -> dot -> unset. */
    fun nextState(state: Int): Int = (state + 1).mod(STATE_COUNT)

    private fun circled(s: Int) = s == SINGLE || s == DOUBLE
    private fun weight(s: Int) = if (circled(s)) s else 0

    /** States grid (rows of columns) from userValues; out-of-range values read as unset. */
    fun states(board: HeyawakeEngine.Board, userValues: Map<String, Int>): Array<IntArray> =
        Array(board.height) { r ->
            IntArray(board.width) { c -> (userValues[cellKey(c, r)] ?: UNSET).takeIf { it in 0 until STATE_COUNT } ?: UNSET }
        }

    /** What "Errors On" marks; see [errors]. */
    class Errors(val rooms: Set<Int>, val cells: Set<Pair<Int, Int>>)

    /**
     * Port of heyamaruErrors: clued rooms (indexes into the board's rooms) over their
     * number, or with no unset cell left and off it; circled cells (row, col) that touch
     * another circle or see a ◎ along a row or column with no ○ between.
     */
    fun errors(board: HeyawakeEngine.Board, states: Array<IntArray>): Errors {
        val ids = HeyawakeEngine.computeRoomIds(board)
        val total = IntArray(board.rooms.size)
        val open = BooleanArray(board.rooms.size)
        for (r in 0 until board.height) for (c in 0 until board.width) {
            val id = ids[r][c]
            if (id < 0) continue
            total[id] += weight(states[r][c])
            if (states[r][c] == UNSET) open[id] = true
        }
        val rooms = board.rooms.indices.filter { id ->
            val clue = board.rooms[id].clue ?: return@filter false
            total[id] > clue || (!open[id] && total[id] != clue)
        }.toSet()

        val cells = mutableSetOf<Pair<Int, Int>>()
        for (r in 0 until board.height) for (c in 0 until board.width) {
            if (!circled(states[r][c])) continue
            if (c + 1 < board.width && circled(states[r][c + 1])) { cells += r to c; cells += r to c + 1 }
            if (r + 1 < board.height && circled(states[r + 1][c])) { cells += r to c; cells += r + 1 to c }
        }
        val lines = (0 until board.height).map { r -> (0 until board.width).map { c -> r to c } } +
            (0 until board.width).map { c -> (0 until board.height).map { r -> r to c } }
        for (line in lines) {
            var lastDouble: Pair<Int, Int>? = null
            for (cell in line) {
                when (states[cell.first][cell.second]) {
                    SINGLE -> lastDouble = null
                    DOUBLE -> {
                        lastDouble?.let { cells += it; cells += cell }
                        lastDouble = cell
                    }
                }
            }
        }
        return Errors(rooms, cells)
    }

    /** True when the cells without a circle form one orthogonally connected region. */
    fun openCellsConnected(states: Array<IntArray>): Boolean {
        val rows = states.size
        val cols = if (rows > 0) states[0].size else 0
        var start: Pair<Int, Int>? = null
        var open = 0
        for (r in 0 until rows) for (c in 0 until cols) if (!circled(states[r][c])) {
            open++
            if (start == null) start = r to c
        }
        if (start == null) return false
        val seen = Array(rows) { BooleanArray(cols) }
        val stack = ArrayDeque(listOf(start))
        seen[start.first][start.second] = true
        var count = 0
        while (stack.isNotEmpty()) {
            val (r, c) = stack.removeLast()
            count++
            for ((nr, nc) in listOf(r - 1 to c, r + 1 to c, r to c - 1, r to c + 1)) {
                if (nr in 0 until rows && nc in 0 until cols && !seen[nr][nc] && !circled(states[nr][nc])) {
                    seen[nr][nc] = true
                    stack.addLast(nr to nc)
                }
            }
        }
        return count == open
    }

    /** Port of validateHeyamaru. Unset and dot cells both count as no circle. */
    fun isSolved(board: HeyawakeEngine.Board, states: Array<IntArray>): Boolean {
        if (board.width <= 0 || board.height <= 0) return false
        val ids = HeyawakeEngine.computeRoomIds(board)
        val total = IntArray(board.rooms.size)
        for (r in 0 until board.height) for (c in 0 until board.width) {
            if (ids[r][c] >= 0) total[ids[r][c]] += weight(states[r][c])
        }
        if (board.rooms.withIndex().any { (id, room) -> room.clue != null && total[id] != room.clue }) return false
        val filled = Array(states.size) { r -> IntArray(states[r].size) { c -> if (states[r][c] == UNSET) DOT else states[r][c] } }
        if (errors(board, filled).cells.isNotEmpty()) return false
        return openCellsConnected(states)
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject {
        val board = parseBoard(puzzle)
        val states = states(board, userValues)
        return JsonObject(mapOf("states" to JsonArray(states.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })))
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? {
        val board = parseBoard(puzzle)
        val states = SolutionCheck.grid(puzzle.solutionRepr?.get("states"), board.height, board.width) ?: return null
        return SolutionCheck.matches(userValues) { key, value ->
            val (c, r) = SolutionCheck.pair(key) ?: return@matches null
            val want = states.getOrNull(r)?.getOrNull(c) ?: return@matches null
            if (value == UNSET) null else want == (if (value == DOT) 0 else value)
        }
    }

    /** Decided cells (○, ◎ or dot) over all cells, as frontend/src/progress/heyamaru.ts. */
    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val board = parseBoard(puzzle)
        val total = board.width * board.height
        if (total < 1) return 0.0
        val decided = states(board, userValues).sumOf { row -> row.count { it != UNSET } }
        return decided.toDouble() / total * 100.0
    }

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> {
        val board = parseBoard(puzzle)
        val rows = answer["states"] as? JsonArray ?: return emptyMap()
        val result = mutableMapOf<String, Int>()
        for (r in 0 until board.height) {
            val row = rows.getOrNull(r) as? JsonArray ?: continue
            for (c in 0 until board.width) {
                val s = (row.getOrNull(c) as? JsonPrimitive)?.intOrNull ?: continue
                if (s in 1 until STATE_COUNT) result[cellKey(c, r)] = s
            }
        }
        return result
    }

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val board = parseBoard(puzzle)
        return isSolved(board, states(board, userValues))
    }
}
