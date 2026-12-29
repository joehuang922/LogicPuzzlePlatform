package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/**
 * Balloon Box (風船箱, puzzle type 70). Ports frontend/src/components/balloonBoxRules.ts,
 * the extractor (frontend/src/extractors/balloonBox.ts) and progress
 * (frontend/src/progress/balloonBox.ts); keep the two in step.
 *
 * canonRepr: { cells }: rows x cols, -1 = grey cell, 0 = white cell, n >= 1 = white cell
 * with the number n.
 *
 * userValues: "h:r,c" / "v:r,c" = 1 for a string segment between (r, c) and its right /
 * lower neighbour; "wh:r,c" / "wv:r,c" = 1 for a balloon wall between (r, c) and its lower
 * / right neighbour (only between two grey cells).
 *
 * answer: { lines: { h, v }, walls: { h, v } } (full grids, like the web extractor).
 */
object BalloonBoxEngine : PuzzleEngine {
    override val puzzleType: Int = 70

    const val GREY = -1

    /** A tap within this fraction of a cell of a dashed line between two grey cells toggles its wall. */
    const val EDGE_HIT = 0.25f

    fun hKey(r: Int, c: Int): String = "h:$r,$c"

    fun vKey(r: Int, c: Int): String = "v:$r,$c"

    fun whKey(r: Int, c: Int): String = "wh:$r,$c"

    fun wvKey(r: Int, c: Int): String = "wv:$r,$c"

    data class Board(val cells: List<List<Int>>) {
        val rows: Int get() = cells.size
        val cols: Int get() = cells.firstOrNull()?.size ?: 0

        fun value(r: Int, c: Int): Int = cells.getOrNull(r)?.getOrNull(c) ?: 0

        fun isGrey(r: Int, c: Int): Boolean = cells.getOrNull(r)?.getOrNull(c) == GREY

        fun numbers(): List<Pair<Int, Int>> = buildList {
            for (r in 0 until rows) for (c in 0 until cols) if (value(r, c) > 0) add(r to c)
        }
    }

    /** Strings (h rows x (cols-1), v (rows-1) x cols) and walls (h (rows-1) x cols, v rows x (cols-1)). */
    class State(
        val lineH: Array<IntArray>,
        val lineV: Array<IntArray>,
        val wallH: Array<IntArray>,
        val wallV: Array<IntArray>,
    )

    fun parseBoard(puzzle: Puzzle): Board = boardFromCanon(puzzle.canonRepr)

    fun boardFromCanon(canon: JsonObject): Board = Board(intGrid(canon["cells"]))

    fun canonOf(board: Board): JsonObject = JsonObject(mapOf("cells" to grid(board.cells)))

    private fun grid(g: List<List<Int>>) = JsonArray(g.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })

    private fun grid(a: Array<IntArray>) = JsonArray(a.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })

    private fun intGrid(el: JsonElement?): List<List<Int>> =
        (el as? JsonArray)?.map { row -> (row as? JsonArray)?.map { (it as? JsonPrimitive)?.intOrNull ?: 0 } ?: emptyList() }
            ?: emptyList()

    fun state(rows: Int, cols: Int, userValues: Map<String, Int>): State {
        fun g(h: Int, w: Int, key: (Int, Int) -> String) =
            Array(maxOf(h, 0)) { r -> IntArray(maxOf(w, 0)) { c -> if (userValues[key(r, c)] == 1) 1 else 0 } }
        return State(
            g(rows, cols - 1, ::hKey),
            g(rows - 1, cols, ::vKey),
            g(rows - 1, cols, ::whKey),
            g(rows, cols - 1, ::wvKey),
        )
    }

    private fun Array<IntArray>.at(r: Int, c: Int): Int = getOrNull(r)?.getOrNull(c) ?: 0

    /** The cells joined to (r, c) by a string segment. */
    fun neighbours(s: State, r: Int, c: Int): List<Pair<Int, Int>> = buildList {
        if (s.lineH.at(r, c - 1) == 1) add(r to c - 1)
        if (s.lineH.at(r, c) == 1) add(r to c + 1)
        if (s.lineV.at(r - 1, c) == 1) add(r - 1 to c)
        if (s.lineV.at(r, c) == 1) add(r + 1 to c)
    }

    /** Grey areas as split by the walls: balloon id per cell (-1 white), members, and rectangle-ness. */
    class Balloons(val ids: Array<IntArray>, val cells: List<List<Pair<Int, Int>>>, val rect: BooleanArray)

    fun balloons(board: Board, s: State): Balloons {
        val rows = board.rows
        val cols = board.cols
        val ids = Array(rows) { IntArray(cols) { -1 } }
        val all = ArrayList<List<Pair<Int, Int>>>()
        for (r in 0 until rows) for (c in 0 until cols) {
            if (!board.isGrey(r, c) || ids[r][c] >= 0) continue
            val id = all.size
            val members = arrayListOf(r to c)
            ids[r][c] = id
            var i = 0
            while (i < members.size) {
                val (cr, cc) = members[i++]
                val next = listOf(
                    Triple(cr - 1, cc, s.wallH.at(cr - 1, cc) != 1),
                    Triple(cr + 1, cc, s.wallH.at(cr, cc) != 1),
                    Triple(cr, cc - 1, s.wallV.at(cr, cc - 1) != 1),
                    Triple(cr, cc + 1, s.wallV.at(cr, cc) != 1),
                )
                for ((nr, nc, open) in next) {
                    if (open && board.isGrey(nr, nc) && ids[nr][nc] < 0) {
                        ids[nr][nc] = id
                        members.add(nr to nc)
                    }
                }
            }
            all.add(members)
        }
        val rect = BooleanArray(all.size) { id ->
            val members = all[id]
            val r0 = members.minOf { it.first }
            val r1 = members.maxOf { it.first }
            val c0 = members.minOf { it.second }
            val c1 = members.maxOf { it.second }
            (r1 - r0 + 1) * (c1 - c0 + 1) == members.size && members.none { (r, c) ->
                (s.wallH.at(r, c) == 1 && ids.getOrNull(r + 1)?.getOrNull(c) == id) ||
                    (s.wallV.at(r, c) == 1 && ids.getOrNull(r)?.getOrNull(c + 1) == id)
            }
        }
        return Balloons(ids, all, rect)
    }

    /** A string followed from its number: the cells after the number, and the grey cell it ends in (null when it stops short). */
    data class Trace(val path: List<Pair<Int, Int>>, val end: Pair<Int, Int>?)

    fun traceFrom(board: Board, s: State, r: Int, c: Int): Trace? {
        val first = neighbours(s, r, c)
        if (first.size != 1) return null
        val path = ArrayList<Pair<Int, Int>>()
        val seen = hashSetOf(r to c)
        var prev = r to c
        var cur = first[0]
        while (true) {
            if (!seen.add(cur)) return Trace(path, null)
            path.add(cur)
            if (board.isGrey(cur.first, cur.second)) return Trace(path, cur)
            if (board.value(cur.first, cur.second) > 0) return Trace(path, null)
            val onward = neighbours(s, cur.first, cur.second).filter { it != prev }
            if (onward.size != 1) return Trace(path, null)
            prev = cur
            cur = onward[0]
        }
    }

    /** How many string segments run from a white cell into each balloon. */
    private fun entries(board: Board, s: State, b: Balloons): IntArray = IntArray(b.cells.size) { id ->
        b.cells[id].sumOf { (r, c) -> neighbours(s, r, c).count { (nr, nc) -> !board.isGrey(nr, nc) } }
    }

    /** Web: validateBalloonBox. */
    fun solved(board: Board, s: State): Boolean {
        var whites = 0
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            val v = board.value(r, c)
            val nb = neighbours(s, r, c)
            if (v == GREY) {
                if (nb.size > 1) return false
                if (nb.any { (nr, nc) -> board.isGrey(nr, nc) }) return false
            } else {
                whites++
                if (nb.size != (if (v > 0) 1 else 2)) return false
            }
        }
        val b = balloons(board, s)
        if (b.rect.any { !it }) return false
        val hits = IntArray(b.cells.size)
        var covered = 0
        val numbers = board.numbers()
        for ((r, c) in numbers) {
            val end = traceFrom(board, s, r, c)?.takeIf { it.end != null } ?: return false
            val id = b.ids[end.end!!.first][end.end.second]
            if (b.cells[id].size != board.value(r, c)) return false
            hits[id]++
            covered += end.path.size - 1
        }
        if (hits.any { it != 1 }) return false
        return covered == whites - numbers.size
    }

    /** Web: balloonBoxProgress (cells in finished sets / all cells, rounded to a whole percent). */
    fun progress(board: Board, s: State): Double {
        val rows = board.rows
        val cols = board.cols
        if (rows * cols == 0) return 0.0
        var done = 0
        for (r in 0 until rows) for (c in 0 until cols) {
            if (!board.isGrey(r, c) && neighbours(s, r, c).isNotEmpty()) done++
        }
        val b = balloons(board, s)
        val into = entries(board, s, b)
        for (id in b.cells.indices) if (b.rect[id] && into[id] == 1) done += b.cells[id].size
        return Math.round(done.toDouble() / (rows * cols) * 100.0).toDouble()
    }

    /** Web: brokenParts. Cells tinted red, numbers drawn red and balloons (ids) tinted red. */
    data class Broken(val cells: Set<Pair<Int, Int>>, val numbers: Set<Pair<Int, Int>>, val balloons: Set<Int>)

    fun broken(board: Board, s: State): Broken {
        val cells = HashSet<Pair<Int, Int>>()
        val numbers = HashSet<Pair<Int, Int>>()
        val balloons = HashSet<Int>()
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            val v = board.value(r, c)
            val nb = neighbours(s, r, c)
            when {
                v == GREY -> {
                    if (nb.size > 1) cells.add(r to c)
                    for ((nr, nc) in nb) if (board.isGrey(nr, nc)) { cells.add(r to c); cells.add(nr to nc) }
                }
                v > 0 -> if (nb.size > 1) numbers.add(r to c)
                nb.size > 2 -> cells.add(r to c)
            }
        }
        val b = balloons(board, s)
        val into = entries(board, s, b)
        for (id in into.indices) if (into[id] >= 2 || (into[id] == 1 && !b.rect[id])) balloons.add(id)
        for ((r, c) in board.numbers()) {
            val end = traceFrom(board, s, r, c)?.end ?: continue
            val id = b.ids[end.first][end.second]
            if (!b.rect[id] || b.cells[id].size != board.value(r, c)) {
                numbers.add(r to c)
                balloons.add(id)
            }
        }
        return Broken(cells, numbers, balloons)
    }

    /** The wall key nearest a fractional point (x = col, y = row) when it is within [EDGE_HIT] and between two grey cells (web: wallAt). */
    fun wallAt(board: Board, x: Float, y: Float): String? {
        val r = kotlin.math.floor(y).toInt()
        val c = kotlin.math.floor(x).toInt()
        if (r < 0 || r >= board.rows || c < 0 || c >= board.cols) return null
        val fy = y - r
        val fx = x - c
        data class Slot(val d: Float, val key: String, val a: Pair<Int, Int>, val b: Pair<Int, Int>)
        val best = listOf(
            Slot(fy, whKey(r - 1, c), r - 1 to c, r to c),
            Slot(1 - fy, whKey(r, c), r to c, r + 1 to c),
            Slot(fx, wvKey(r, c - 1), r to c - 1, r to c),
            Slot(1 - fx, wvKey(r, c), r to c, r to c + 1),
        ).filter { it.d <= EDGE_HIT }.minByOrNull { it.d } ?: return null
        if (!board.isGrey(best.a.first, best.a.second) || !board.isGrey(best.b.first, best.b.second)) return null
        return best.key
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject {
        val board = parseBoard(puzzle)
        val s = state(board.rows, board.cols, userValues)
        return JsonObject(
            mapOf(
                "lines" to JsonObject(mapOf("h" to grid(s.lineH), "v" to grid(s.lineV))),
                "walls" to JsonObject(mapOf("h" to grid(s.wallH), "v" to grid(s.wallV))),
            )
        )
    }

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> {
        val out = HashMap<String, Int>()
        fun read(el: JsonElement?, key: (Int, Int) -> String) {
            (el as? JsonArray)?.forEachIndexed { r, row ->
                (row as? JsonArray)?.forEachIndexed { c, x ->
                    if ((x as? JsonPrimitive)?.intOrNull == 1) out[key(r, c)] = 1
                }
            }
        }
        val lines = answer["lines"] as? JsonObject
        val walls = answer["walls"] as? JsonObject
        read(lines?.get("h"), ::hKey)
        read(lines?.get("v"), ::vKey)
        read(walls?.get("h"), ::whKey)
        read(walls?.get("v"), ::wvKey)
        return out
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? {
        val board = parseBoard(puzzle)
        val lines = puzzle.solutionRepr?.get("lines") as? JsonObject ?: return null
        val walls = puzzle.solutionRepr["walls"] as? JsonObject ?: return null
        val expect = SolutionCheck.layered(
            "h:" to SolutionCheck.grid(lines["h"], board.rows, board.cols - 1),
            "v:" to SolutionCheck.grid(lines["v"], board.rows - 1, board.cols),
            "wh:" to SolutionCheck.grid(walls["h"], board.rows - 1, board.cols),
            "wv:" to SolutionCheck.grid(walls["v"], board.rows, board.cols - 1),
        )
        return SolutionCheck.matches(userValues, expect)
    }

    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val board = parseBoard(puzzle)
        return progress(board, state(board.rows, board.cols, userValues))
    }

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val board = parseBoard(puzzle)
        return solved(board, state(board.rows, board.cols, userValues))
    }
}
