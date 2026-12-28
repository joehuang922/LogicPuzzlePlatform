package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.CountryRoadEngine.Board
import com.puzzleplatform.player.puzzle.CountryRoadEngine.Loop
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import kotlin.math.sign

/**
 * Fake Arrow (puzzle type 61). Ports frontend/src/components/fakeArrowRules.ts, the
 * extractor (frontend/src/extractors/fakeArrow.ts) and progress
 * (frontend/src/progress/fakeArrow.ts).
 *
 * canonRepr: { cells, grids: { h, v } }: Country Road's walls format, with cells holding
 * arrows (0 none, 1 up, 2 right, 3 down, 4 left). The board is a [CountryRoadEngine.Board].
 *
 * userValues (as Country Road): "h:r,c" / "v:r,c" = 1 for a loop segment; "m:r,c" is the
 * shared shade/mark tap cycle ([cellKey]): on an arrow cell 1 (shaded) is a black, fake
 * arrow and 2 (marked) a • "true"; on a plain cell 1 is × and 2 is •.
 *
 * answer: { edges: { h, v }, fakes, marks } (full grids, like the web extractor): fakes 1
 * = painted arrow; marks the aids left (× 1, • 2).
 */
object FakeArrowEngine : ShadeMarkEngine {
    override val puzzleType: Int = 61

    const val SHADED = ShadeCycle.SHADED
    const val DOT = ShadeCycle.MARKED

    /** Row / column step of each arrow code. */
    val STEP: Map<Int, Pair<Int, Int>> = mapOf(1 to (-1 to 0), 2 to (0 to 1), 3 to (1 to 0), 4 to (0 to -1))

    override fun cellKey(col: Int, row: Int): String = "m:$row,$col"

    fun hKey(r: Int, c: Int): String = CountryRoadEngine.hKey(r, c)

    fun vKey(r: Int, c: Int): String = CountryRoadEngine.vKey(r, c)

    fun parseBoard(puzzle: Puzzle): Board = CountryRoadEngine.boardFromCanon(puzzle.canonRepr)

    fun isArrow(board: Board, r: Int, c: Int): Boolean = board.number(r, c) in 1..4

    fun loop(rows: Int, cols: Int, userValues: Map<String, Int>): Loop = CountryRoadEngine.loop(rows, cols, userValues)

    /** The tap-cycle state per cell: 0, [SHADED] or [DOT]. */
    fun marks(rows: Int, cols: Int, userValues: Map<String, Int>): Array<IntArray> =
        CountryRoadEngine.marks(rows, cols, userValues)

    fun fakes(board: Board, marks: Array<IntArray>): Array<IntArray> =
        Array(board.rows) { r -> IntArray(board.cols) { c -> if (isArrow(board, r, c) && marks[r][c] == SHADED) 1 else 0 } }

    /** Whether a segment joins (r, c) to (r + dr, c + dc). */
    fun hasSegment(loop: Loop, r: Int, c: Int, dr: Int, dc: Int): Boolean {
        val rr = r + dr
        val cc = c + dc
        return if (dr == 0) loop.h.getOrNull(r)?.getOrNull(minOf(c, cc)) == 1
        else loop.v.getOrNull(minOf(r, rr))?.getOrNull(c) == 1
    }

    /**
     * How the loop meets each arrow, walked one way round: +1 straight in its direction,
     * -1 straight against it, 0 missed, turned in or crossed. Null unless one closed loop.
     */
    fun arrowSigns(board: Board, loop: Loop): Array<IntArray>? {
        val rows = board.rows
        val cols = board.cols
        if (!CountryRoadEngine.isSingleLoop(rows, cols, loop)) return null
        val heads = Array(rows) { arrayOfNulls<Pair<Int, Int>>(cols) }
        var start: Pair<Int, Int>? = null
        loop@ for (r in 0 until rows) for (c in 0 until cols) {
            if (STEP.values.any { (dr, dc) -> hasSegment(loop, r, c, dr, dc) }) { start = r to c; break@loop }
        }
        val (sr, sc) = start ?: return null
        var r = sr
        var c = sc
        var from: Pair<Int, Int>? = null
        while (true) {
            val dir = STEP.values.first { (dr, dc) ->
                hasSegment(loop, r, c, dr, dc) && !(from != null && from.first == -dr && from.second == -dc)
            }
            heads[r][c] = dir
            r += dir.first
            c += dir.second
            from = dir
            if (r == sr && c == sc) break
        }
        return Array(rows) { rr ->
            IntArray(cols) { cc ->
                val head = heads[rr][cc]
                if (!isArrow(board, rr, cc) || head == null) return@IntArray 0
                val (dr, dc) = STEP.getValue(board.number(rr, cc))
                val straight = hasSegment(loop, rr, cc, dr, dc) && hasSegment(loop, rr, cc, -dr, -dc)
                when {
                    !straight -> 0
                    head.first == dr && head.second == dc -> 1
                    else -> -1
                }
            }
        }
    }

    private fun adjacentFakes(fakes: Array<IntArray>): Set<Pair<Int, Int>> = buildSet {
        for (r in fakes.indices) for (c in fakes[r].indices) {
            if (fakes[r][c] != 1) continue
            if (fakes.getOrNull(r + 1)?.getOrNull(c) == 1) { add(r to c); add(r + 1 to c) }
            if (fakes[r].getOrNull(c + 1) == 1) { add(r to c); add(r to c + 1) }
        }
    }

    /** The four rules (web: validateFakeArrow). */
    fun solved(board: Board, loop: Loop, marks: Array<IntArray>): Boolean {
        val rows = board.rows
        val cols = board.cols
        if (rows == 0 || cols == 0) return false
        val signs = arrowSigns(board, loop) ?: return false
        val fakes = fakes(board, marks)
        if (adjacentFakes(fakes).isNotEmpty()) return false
        val (ids, count) = CountryRoadEngine.rooms(board)
        val painted = IntArray(count)
        val armed = BooleanArray(count)
        var way = 0
        for (r in 0 until rows) for (c in 0 until cols) {
            if (!isArrow(board, r, c)) continue
            armed[ids[r][c]] = true
            if (fakes[r][c] == 1) {
                painted[ids[r][c]]++
                continue
            }
            val s = signs[r][c]
            if (s == 0 || (way != 0 && s != way)) return false
            way = s
        }
        for (id in 0 until count) if (!armed[id] || painted[id] != 1) return false
        fun wrongFor(w: Int) = (0 until rows).all { r -> (0 until cols).all { c -> fakes[r][c] != 1 || signs[r][c] != w } }
        return if (way != 0) wrongFor(way) else wrongFor(1) || wrongFor(-1)
    }

    /** What the input already breaks (web: brokenClues): "h:r,c" / "v:r,c" segments and arrow cells. */
    data class Broken(val segments: Set<String>, val arrows: Set<Pair<Int, Int>>)

    fun brokenClues(board: Board, userValues: Map<String, Int>): Broken {
        val rows = board.rows
        val cols = board.cols
        val loop = loop(rows, cols, userValues)
        val marks = marks(rows, cols, userValues)
        val segments = HashSet<String>()
        val arrows = HashSet<Pair<Int, Int>>()
        val deg = CountryRoadEngine.degrees(rows, cols, loop)
        for (r in 0 until rows) for (c in 0 until cols) {
            if (deg[r][c] < 3) continue
            if (c < cols - 1 && loop.h[r][c] == 1) segments.add(hKey(r, c))
            if (c > 0 && loop.h[r][c - 1] == 1) segments.add(hKey(r, c - 1))
            if (r < rows - 1 && loop.v[r][c] == 1) segments.add(vKey(r, c))
            if (r > 0 && loop.v[r - 1][c] == 1) segments.add(vKey(r - 1, c))
        }
        val fakes = fakes(board, marks)
        arrows.addAll(adjacentFakes(fakes))
        val (ids, count) = CountryRoadEngine.rooms(board)
        val cellsOf = List(count) { mutableListOf<Pair<Int, Int>>() }
        for (r in 0 until rows) for (c in 0 until cols) if (isArrow(board, r, c)) cellsOf[ids[r][c]].add(r to c)
        for (cells in cellsOf) {
            val painted = cells.filter { (r, c) -> fakes[r][c] == 1 }
            if (painted.size > 1) arrows.addAll(painted)
            if (cells.isNotEmpty() && cells.all { (r, c) -> marks[r][c] == DOT }) arrows.addAll(cells)
        }
        for (r in 0 until rows) for (c in 0 until cols) {
            if (!isArrow(board, r, c) || marks[r][c] != DOT) continue
            val (dr, dc) = STEP.getValue(board.number(r, c))
            if (hasSegment(loop, r, c, dc, dr) || hasSegment(loop, r, c, -dc, -dr)) arrows.add(r to c)
        }
        val signs = arrowSigns(board, loop)
        if (signs != null) {
            var sum = 0
            for (r in 0 until rows) for (c in 0 until cols) if (fakes[r][c] != 1) sum += signs[r][c]
            val way = sum.sign
            if (way != 0) {
                for (r in 0 until rows) for (c in 0 until cols) {
                    if (fakes[r][c] != 1 && signs[r][c] == -way) arrows.add(r to c)
                }
            }
        }
        return Broken(segments, arrows)
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject {
        val board = parseBoard(puzzle)
        val loop = loop(board.rows, board.cols, userValues)
        val marks = marks(board.rows, board.cols, userValues)
        val fakes = fakes(board, marks)
        val aids = Array(board.rows) { r -> IntArray(board.cols) { c -> if (fakes[r][c] == 1) 0 else marks[r][c] } }
        fun grid(a: Array<IntArray>) = JsonArray(a.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })
        return JsonObject(
            mapOf(
                "edges" to JsonObject(mapOf("h" to grid(loop.h), "v" to grid(loop.v))),
                "fakes" to grid(fakes),
                "marks" to grid(aids),
            )
        )
    }

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> {
        val out = HashMap<String, Int>()
        val edges = answer["edges"] as? JsonObject
        fun read(el: JsonElement?, key: (Int, Int) -> String, keep: (Int) -> Boolean, value: (Int) -> Int = { it }) {
            (el as? JsonArray)?.forEachIndexed { r, row ->
                (row as? JsonArray)?.forEachIndexed { c, x ->
                    val v = (x as? JsonPrimitive)?.intOrNull ?: 0
                    if (keep(v)) out[key(r, c)] = value(v)
                }
            }
        }
        read(edges?.get("h"), ::hKey, { it == 1 })
        read(edges?.get("v"), ::vKey, { it == 1 })
        read(answer["marks"], { r, c -> cellKey(c, r) }, { it == SHADED || it == DOT })
        read(answer["fakes"], { r, c -> cellKey(c, r) }, { it == 1 }) { SHADED }
        return out
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? {
        val board = parseBoard(puzzle)
        val fakes = SolutionCheck.grid(puzzle.solutionRepr?.get("fakes"), board.rows, board.cols) ?: return null
        // On an arrow a mark says whether it is painted; elsewhere, as in Country Road, × or • for the loop.
        val loop = userValues.mapValues { (key, value) ->
            val (r, c) = SolutionCheck.pair(key, "m:") ?: return@mapValues value
            if (board.cells.getOrNull(r)?.getOrNull(c) == 0) value else 0
        }
        val onLoop = CountryRoadEngine.matchesLoop(puzzle, board.rows, board.cols, loop) ?: return null
        return onLoop && SolutionCheck.matches(userValues) { key, value ->
            val (r, c) = SolutionCheck.pair(key, "m:") ?: return@matches null
            if ((board.cells.getOrNull(r)?.getOrNull(c) ?: 0) == 0 || (value != SHADED && value != DOT)) return@matches null
            fakes[r][c] == (if (value == SHADED) 1 else 0)
        } == true
    }

    /** Cells touched by a segment, painted or marked, over all cells (web: fakeArrowProgress). */
    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val board = parseBoard(puzzle)
        val rows = board.rows
        val cols = board.cols
        if (rows * cols == 0) return 0.0
        val deg = CountryRoadEngine.degrees(rows, cols, loop(rows, cols, userValues))
        val marks = marks(rows, cols, userValues)
        var decided = 0
        for (r in 0 until rows) for (c in 0 until cols) if (deg[r][c] > 0 || marks[r][c] != 0) decided++
        return decided.toDouble() / (rows * cols) * 100.0
    }

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val board = parseBoard(puzzle)
        return solved(board, loop(board.rows, board.cols, userValues), marks(board.rows, board.cols, userValues))
    }
}
