package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/**
 * Ore Dango (puzzle type 58). Ports frontend/src/components/oreDangoRules.ts (skewers,
 * errors, completion, progress), frontend/src/extractors/oreDango.ts and the restore in
 * renderers/oreDango.tsx.
 *
 * canonRepr: `{ circles, clues, links }`: rows x cols lattice points (1 a circle), a
 * number per point (-1 none) and `[r1, c1, r2, c2]` straight lines between circles; where two
 * meet on an empty point, the line bends. Paint circles black: a number is its skewer's black count, and no three circles alike follow
 * one another along a skewer, a row or a column (rows and columns skip empty points).
 *
 * userValues "col,row" -> 1 black / 2 dot through the shared shade/mark tap cycle (empty
 * points take no input). answer: `{ states: rows x cols }` (0 unset, 1 black, 2 dot).
 */
object OreDangoEngine : ShadeMarkEngine {
    override val puzzleType: Int = 58

    const val UNSET = ShadeCycle.EMPTY
    const val BLACK = ShadeCycle.SHADED
    const val DOT = ShadeCycle.MARKED

    data class Point(val r: Int, val c: Int)

    /** The canon as lists; may hold mid-edit format problems (see OreDangoAuthoring). */
    data class Board(
        val circles: List<List<Int>>,
        val clues: List<List<Int>>,
        val links: List<List<Int>>,
    ) {
        val rows: Int get() = circles.size
        val cols: Int get() = circles.firstOrNull()?.size ?: 0
        fun onBoard(r: Int, c: Int) = r in 0 until rows && c in 0 until cols
        fun isCircle(r: Int, c: Int) = circles.getOrNull(r)?.getOrNull(c) == 1
        fun clueAt(r: Int, c: Int) = clues.getOrNull(r)?.getOrNull(c) ?: -1
    }

    override fun cellKey(col: Int, row: Int): String = "$col,$row"

    private fun intGrid(el: Any?): List<List<Int>> = (el as? JsonArray)?.map { row ->
        (row as? JsonArray)?.map { (it as? JsonPrimitive)?.intOrNull ?: 0 } ?: emptyList()
    } ?: emptyList()

    fun boardFromCanon(canon: JsonObject): Board {
        val links = (canon["links"] as? JsonArray)?.mapNotNull { el ->
            val l = (el as? JsonArray)?.map { (it as? JsonPrimitive)?.intOrNull ?: return@mapNotNull null }
            l?.takeIf { it.size == 4 }
        } ?: emptyList()
        return Board(intGrid(canon["circles"]), intGrid(canon["clues"]), links)
    }

    fun parseBoard(puzzle: Puzzle): Board = boardFromCanon(puzzle.canonRepr)

    fun canonOf(board: Board): JsonObject = JsonObject(
        mapOf(
            "circles" to grid(board.circles),
            "clues" to grid(board.clues),
            "links" to grid(board.links),
        )
    )

    private fun grid(rows: List<List<Int>>) = JsonArray(rows.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })

    /** Empty lattice points take no input. */
    override fun shadeGroup(puzzle: Puzzle, col: Int, row: Int): ShadeGroup? =
        if (parseBoard(puzzle).isCircle(row, col)) ShadeGroup(listOf(col to row)) else null

    /** Unit step of a straight link (across, down or 45°), or null (port of stepOf). */
    fun stepOf(a: Point, b: Point): Point? {
        val dr = b.r - a.r
        val dc = b.c - a.c
        if (dr == 0 && dc == 0) return null
        if (dr != 0 && dc != 0 && kotlin.math.abs(dr) != kotlin.math.abs(dc)) return null
        return Point(Integer.signum(dr), Integer.signum(dc))
    }

    /** Every lattice point a straight link visits, ends included; empty when it isn't straight. */
    fun pointsOf(link: List<Int>): List<Point> {
        val a = Point(link[0], link[1])
        val b = Point(link[2], link[3])
        val step = stepOf(a, b) ?: return emptyList()
        val n = maxOf(kotlin.math.abs(b.r - a.r), kotlin.math.abs(b.c - a.c))
        return (0..n).map { Point(a.r + step.r * it, a.c + step.c * it) }
    }

    /** The link with its first end first in reading order (port of normLink). */
    fun normLink(a: Point, b: Point): List<Int> =
        if (a.r < b.r || (a.r == b.r && a.c <= b.c)) listOf(a.r, a.c, b.r, b.c) else listOf(b.r, b.c, a.r, a.c)

    fun circlesOf(board: Board): List<Point> =
        (0 until board.rows).flatMap { r -> (0 until board.cols).filter { board.isCircle(r, it) }.map { Point(r, it) } }

    fun adjacency(board: Board, links: List<List<Int>>): Map<Point, List<Point>> {
        val adj = LinkedHashMap<Point, MutableList<Point>>()
        for (l in links) {
            val a = Point(l[0], l[1])
            val b = Point(l[2], l[3])
            if (!board.onBoard(a.r, a.c) || !board.onBoard(b.r, b.c)) continue
            adj.getOrPut(a) { mutableListOf() }.add(b)
            adj.getOrPut(b) { mutableListOf() }.add(a)
        }
        return adj
    }

    /**
     * Circles, and the empty points where a line bends, grouped by [links]: each group in
     * reading order, groups by their first point.
     */
    fun components(board: Board, links: List<List<Int>>): List<List<Point>> {
        val adj = adjacency(board, links)
        val seen = HashSet<Point>()
        val groups = mutableListOf<List<Point>>()
        val nodes = (circlesOf(board) + adj.keys).distinct().sortedWith(compareBy({ it.r }, { it.c }))
        for (p in nodes) {
            if (!seen.add(p)) continue
            val group = mutableListOf<Point>()
            val stack = ArrayDeque(listOf(p))
            while (stack.isNotEmpty()) {
                val q = stack.removeLast()
                group += q
                for (n in adj[q].orEmpty()) if (seen.add(n)) stack.addLast(n)
            }
            groups += group.sortedWith(compareBy({ it.r }, { it.c }))
        }
        return groups
    }

    /** Each skewer in order along its line, from the end first in reading order, without the bends (port of skewersOf). */
    fun skewers(board: Board): List<List<Point>> {
        val adj = adjacency(board, board.links)
        return components(board, board.links).map { group ->
            val start = group.firstOrNull { adj[it].orEmpty().size <= 1 } ?: group[0]
            val path = mutableListOf(start)
            val seen = hashSetOf(start)
            while (true) {
                val next = adj[path.last()].orEmpty().firstOrNull { it !in seen } ?: break
                seen += next
                path += next
            }
            path.filter { board.isCircle(it.r, it.c) }
        }.filter { it.isNotEmpty() }
    }

    /** Skewers, then rows, then columns: where no three alike may follow one another. */
    fun sequences(board: Board): List<List<Point>> {
        val circles = circlesOf(board)
        return skewers(board) +
            (0 until board.rows).map { r -> circles.filter { it.r == r } } +
            (0 until board.cols).map { c -> circles.filter { it.c == c }.sortedBy { it.r } }
    }

    fun states(board: Board, userValues: Map<String, Int>): Array<IntArray> =
        Array(board.rows) { r ->
            IntArray(board.cols) { c ->
                val v = userValues[cellKey(c, r)]
                if (board.isCircle(r, c) && (v == BLACK || v == DOT)) v else UNSET
            }
        }

    /** What "Errors On" marks: numbered circles and circles in three alike, as (row, col). */
    class Errors(val clues: Set<Pair<Int, Int>>, val cells: Set<Pair<Int, Int>>)

    /** Port of oreDangoErrors. */
    fun errors(board: Board, states: Array<IntArray>): Errors {
        val clues = mutableSetOf<Pair<Int, Int>>()
        val cells = mutableSetOf<Pair<Int, Int>>()
        for (skewer in skewers(board)) {
            val black = skewer.count { states[it.r][it.c] == BLACK }
            val open = skewer.any { states[it.r][it.c] == UNSET }
            for (p in skewer) {
                val n = board.clueAt(p.r, p.c)
                if (n >= 0 && (black > n || (!open && black != n))) clues += p.r to p.c
            }
        }
        for (seq in sequences(board)) {
            for (i in 0 until seq.size - 2) {
                val trio = seq.subList(i, i + 3)
                val s = trio.map { states[it.r][it.c] }
                if (s[0] != UNSET && s.all { it == s[0] }) trio.forEach { cells += it.r to it.c }
            }
        }
        return Errors(clues, cells)
    }

    /** Port of validateOreDango: unset and dot are both white. */
    fun isSolved(board: Board, states: Array<IntArray>): Boolean {
        if (circlesOf(board).isEmpty() || OreDangoAuthoring.formatProblemCells(board).isNotEmpty()) return false
        fun black(p: Point) = states.getOrNull(p.r)?.getOrNull(p.c) == BLACK
        for (skewer in skewers(board)) {
            val count = skewer.count(::black)
            if (skewer.any { board.clueAt(it.r, it.c) >= 0 && board.clueAt(it.r, it.c) != count }) return false
        }
        for (seq in sequences(board)) {
            for (i in 0 until seq.size - 2) {
                val b = seq.subList(i, i + 3).map(::black)
                if (b[0] == b[1] && b[1] == b[2]) return false
            }
        }
        return true
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject {
        val board = parseBoard(puzzle)
        val states = states(board, userValues)
        return JsonObject(mapOf("states" to JsonArray(states.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })))
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? {
        val board = parseBoard(puzzle)
        val states = SolutionCheck.grid(puzzle.solutionRepr?.get("states"), board.rows, board.cols) ?: return null
        return SolutionCheck.matches(userValues, SolutionCheck.onOff(states, "", BLACK, DOT, rowFirst = false))
    }

    /** Circles painted black or dotted over all circles, as frontend/src/progress/oreDango.ts. */
    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val board = parseBoard(puzzle)
        val total = circlesOf(board).size
        if (total == 0) return 0.0
        val decided = states(board, userValues).sumOf { row -> row.count { it != UNSET } }
        return decided.toDouble() / total * 100.0
    }

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> {
        val board = parseBoard(puzzle)
        val rows = answer["states"] as? JsonArray ?: return emptyMap()
        val result = mutableMapOf<String, Int>()
        for (r in 0 until board.rows) {
            val row = rows.getOrNull(r) as? JsonArray ?: continue
            for (c in 0 until board.cols) {
                val s = (row.getOrNull(c) as? JsonPrimitive)?.intOrNull ?: continue
                if (board.isCircle(r, c) && (s == BLACK || s == DOT)) result[cellKey(c, r)] = s
            }
        }
        return result
    }

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val board = parseBoard(puzzle)
        return isSolved(board, states(board, userValues))
    }
}
