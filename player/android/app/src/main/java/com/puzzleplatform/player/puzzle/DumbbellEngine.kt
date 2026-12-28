package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.CountryRoadEngine.Board
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.sign

/**
 * Dumbbell (puzzle type 57). Ports frontend/src/components/dumbbellRules.ts, the extractor
 * (frontend/src/extractors/dumbbell.ts) and progress (frontend/src/progress/dumbbell.ts).
 *
 * canonRepr: Country Road's { cells, grids: { h, v } } ([CountryRoadEngine.Board]): rooms by
 * walls, a room may hold one number (its dumbbell's length in cells).
 *
 * userValues: "d:r1,c1,r2,c2" = 1 for a dumbbell from (r1, c1) to (r2, c2), ends in
 * row-major order; "x:r,c" = 1 for a × mark.
 *
 * answer: { dumbbells: [[r1, c1, r2, c2], ...], marks: rows x cols }.
 */
object DumbbellEngine : PuzzleEngine {
    override val puzzleType: Int = 57

    /** A dumbbell's two ends; [normalized] puts them in row-major order. */
    data class Dumbbell(val r1: Int, val c1: Int, val r2: Int, val c2: Int) {
        fun normalized(): Dumbbell =
            if (r1 < r2 || (r1 == r2 && c1 <= c2)) this else Dumbbell(r2, c2, r1, c1)

        val key: String get() = normalized().let { "d:${it.r1},${it.c1},${it.r2},${it.c2}" }

        val ends: List<Pair<Int, Int>> get() = listOf(r1 to c1, r2 to c2)

        /** The cells covered, ends included, or null when not straight and 3+ long (web: dumbbellCells). */
        fun cells(): List<Pair<Int, Int>>? {
            if (r1 != r2 && c1 != c2) return null
            val n = max(abs(r1 - r2), abs(c1 - c2)) + 1
            if (n < 3) return null
            val sr = (r2 - r1).sign
            val sc = (c2 - c1).sign
            return List(n) { i -> r1 + sr * i to c1 + sc * i }
        }
    }

    fun markKey(r: Int, c: Int): String = "x:$r,$c"

    fun parseBoard(puzzle: Puzzle): Board = CountryRoadEngine.parseBoard(puzzle)

    private fun ints(key: String): List<Int>? =
        key.substring(2).split(",").map { it.toIntOrNull() ?: return null }

    /** The placed dumbbells, in-board and deduplicated, sorted (web: fromValues). */
    fun dumbbells(board: Board, userValues: Map<String, Int>): List<Dumbbell> {
        fun inBoard(r: Int, c: Int) = r in 0 until board.rows && c in 0 until board.cols
        return userValues.entries.asSequence()
            .filter { (k, v) -> v == 1 && k.startsWith("d:") }
            .mapNotNull { (k, _) -> ints(k)?.takeIf { it.size == 4 } }
            .map { Dumbbell(it[0], it[1], it[2], it[3]).normalized() }
            .filter { inBoard(it.r1, it.c1) && inBoard(it.r2, it.c2) }
            .distinct()
            .sortedWith(compareBy({ it.r1 }, { it.c1 }, { it.r2 }, { it.c2 }))
            .toList()
    }

    fun marks(board: Board, userValues: Map<String, Int>): Array<IntArray> {
        val out = Array(board.rows) { IntArray(board.cols) }
        for ((k, v) in userValues) {
            if (v != 1 || !k.startsWith("x:")) continue
            val p = ints(k)?.takeIf { it.size == 2 } ?: continue
            if (p[0] in 0 until board.rows && p[1] in 0 until board.cols) out[p[0]][p[1]] = 1
        }
        return out
    }

    /** The dumbbell covering (r, c), if any (web: dumbbellAt). */
    fun dumbbellAt(dumbbells: List<Dumbbell>, r: Int, c: Int): Dumbbell? =
        dumbbells.firstOrNull { d -> d.cells()?.contains(r to c) == true }

    /**
     * userValues changes placing [d] (web: placeDumbbell): every dumbbell it would overlap
     * goes. Empty for an invalid one.
     */
    fun placeChanges(board: Board, userValues: Map<String, Int>, d: Dumbbell): Map<String, Int> {
        val cells = d.cells()?.toSet() ?: return emptyMap()
        val out = HashMap<String, Int>()
        for (o in dumbbells(board, userValues)) {
            if (o.cells().orEmpty().any { it in cells }) out[o.key] = 0
        }
        out[d.key] = 1
        return out
    }

    /** userValues changes for a tap: remove the dumbbell there, or toggle the cell's ×. */
    fun tapChanges(board: Board, userValues: Map<String, Int>, r: Int, c: Int): Map<String, Int> {
        if (r !in 0 until board.rows || c !in 0 until board.cols) return emptyMap()
        dumbbellAt(dumbbells(board, userValues), r, c)?.let { return mapOf(it.key to 0) }
        val k = markKey(r, c)
        return mapOf(k to if (userValues[k] == 1) 0 else 1)
    }

    private val ORTHO = listOf(1 to 0, -1 to 0, 0 to 1, 0 to -1)

    private fun roomClues(board: Board, ids: Array<IntArray>, count: Int): IntArray {
        val clue = IntArray(count)
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            if (board.number(r, c) > 0) clue[ids[r][c]] = board.number(r, c)
        }
        return clue
    }

    /** The four rules (web: validateDumbbell). */
    fun solved(board: Board, dumbbells: List<Dumbbell>): Boolean {
        val (ids, count) = CountryRoadEngine.rooms(board)
        val clue = roomClues(board, ids, count)
        if (dumbbells.size != count) return false
        val covered = HashSet<Pair<Int, Int>>()
        val ends = HashSet<Pair<Int, Int>>()
        val used = HashSet<Int>()
        for (d in dumbbells) {
            val cells = d.cells() ?: return false
            if (cells.any { (r, c) -> r !in 0 until board.rows || c !in 0 until board.cols }) return false
            for (cell in cells) if (!covered.add(cell)) return false
            val room = ids[d.r1][d.c1]
            if (ids[d.r2][d.c2] != room || !used.add(room)) return false
            if (clue[room] > 0 && cells.size != clue[room]) return false
            ends.addAll(d.ends)
        }
        if (ends.any { (r, c) -> ORTHO.any { (dr, dc) -> (r + dr to c + dc) in ends } }) return false
        return used.size == count
    }

    /** What the placed dumbbells already break (web: brokenClues). */
    data class Broken(
        val rooms: Set<Int>,
        val numbers: Set<Pair<Int, Int>>,
        val circles: Set<Pair<Int, Int>>,
        val cells: Set<Pair<Int, Int>>,
    )

    fun brokenClues(board: Board, userValues: Map<String, Int>): Broken {
        val dumbbells = dumbbells(board, userValues)
        val (ids, count) = CountryRoadEngine.rooms(board)
        val clue = roomClues(board, ids, count)
        val inRoom = List(count) { ArrayList<Int>() }
        val cover = HashMap<Pair<Int, Int>, Int>()
        val ends = HashSet<Pair<Int, Int>>()
        dumbbells.forEachIndexed { i, d ->
            for (cell in d.cells().orEmpty()) cover[cell] = (cover[cell] ?: 0) + 1
            for ((r, c) in d.ends) {
                inRoom[ids[r][c]].add(i)
                ends.add(r to c)
            }
        }
        val rooms = HashSet<Int>()
        val numbers = HashSet<Pair<Int, Int>>()
        inRoom.forEachIndexed { room, list ->
            if (list.size > 2 || (list.size == 2 && list[0] != list[1])) rooms.add(room)
            if (list.size == 2 && list[0] == list[1] && clue[room] > 0) {
                val len = dumbbells[list[0]].cells()?.size ?: 0
                if (len != clue[room]) {
                    for (r in 0 until board.rows) for (c in 0 until board.cols) {
                        if (board.number(r, c) > 0 && ids[r][c] == room) numbers.add(r to c)
                    }
                }
            }
        }
        val circles = ends.filter { (r, c) -> ORTHO.any { (dr, dc) -> (r + dr to c + dc) in ends } }.toSet()
        return Broken(rooms, numbers, circles, cover.filterValues { it > 1 }.keys)
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject {
        val board = parseBoard(puzzle)
        val ds = dumbbells(board, userValues)
        val marks = marks(board, userValues)
        return JsonObject(
            mapOf(
                "dumbbells" to JsonArray(ds.map { d ->
                    JsonArray(listOf(d.r1, d.c1, d.r2, d.c2).map { JsonPrimitive(it) })
                }),
                "marks" to JsonArray(marks.map { row -> JsonArray(row.map { JsonPrimitive(it) }) }),
            )
        )
    }

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> {
        val out = HashMap<String, Int>()
        (answer["dumbbells"] as? JsonArray)?.forEach { el ->
            val n = (el as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.intOrNull } ?: return@forEach
            if (n.size == 4) out[Dumbbell(n[0], n[1], n[2], n[3]).key] = 1
        }
        (answer["marks"] as? JsonArray)?.forEachIndexed { r, row ->
            (row as? JsonArray)?.forEachIndexed { c, el ->
                if ((el as? JsonPrimitive)?.intOrNull == 1) out[markKey(r, c)] = 1
            }
        }
        return out
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? {
        val placed = (puzzle.solutionRepr?.get("dumbbells") as? JsonArray ?: return null).map { d ->
            val (r1, c1, r2, c2) = SolutionCheck.grid(JsonArray(listOf(d)), 1, 4)?.first() ?: return null
            Dumbbell(r1, c1, r2, c2)
        }
        return SolutionCheck.matches(userValues) { key, value ->
            if (value != 1) return@matches null
            if (key.startsWith("d:")) return@matches placed.any { it.key == key }
            val cell = SolutionCheck.pair(key, "x:") ?: return@matches null
            placed.none { d -> d.cells()?.contains(cell) == true }
        }
    }

    /** Rooms holding exactly two circles, over all rooms (web: dumbbellProgress). */
    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val board = parseBoard(puzzle)
        val (ids, count) = CountryRoadEngine.rooms(board)
        if (count == 0) return 0.0
        val n = IntArray(count)
        for (d in dumbbells(board, userValues)) for ((r, c) in d.ends) n[ids[r][c]]++
        return n.count { it == 2 }.toDouble() / count * 100.0
    }

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val board = parseBoard(puzzle)
        return board.rows > 0 && board.cols > 0 && solved(board, dumbbells(board, userValues))
    }
}
