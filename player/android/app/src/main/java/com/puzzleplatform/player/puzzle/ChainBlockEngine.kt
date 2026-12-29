package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/**
 * Chain Block (puzzle type 51). Ports frontend/src/components/chainBlockRules.ts, the
 * extractor (frontend/src/extractors/chainBlock.ts) and progress
 * (frontend/src/progress/chainBlock.ts).
 *
 * canonRepr: { cells: rows x cols } — 0 empty, n > 0 a black clue cell with number n,
 * -1 a black clue cell with '?'. Clue cells are shaded and take no input.
 *
 * Shade blocks (orthogonally connected shaded cells): each holds exactly one clue, a
 * number gives its size, every block touches another at a corner, and no two blocks of
 * one chain (blocks linked through corners) have the same size and shape.
 *
 * userValues "col,row" -> 1 shaded / 2 dot, through the shared shade/mark tap cycle;
 * clue cells never stored. answer: { states: rows x cols } (0 unset, 1 shaded, 2 dot;
 * clue cells 1).
 */
object ChainBlockEngine : ShadeMarkEngine {
    override val puzzleType: Int = 51

    const val UNSET = ShadeCycle.EMPTY
    const val SHADED = ShadeCycle.SHADED
    const val DOT = ShadeCycle.MARKED
    /** A '?' clue in `cells`. */
    const val QUESTION = -1

    override fun cellKey(col: Int, row: Int): String = "$col,$row"

    /** The clue grid, rectangular (short rows padded with 0). */
    data class Board(val cells: List<List<Int>>) {
        val rows: Int get() = cells.size
        val cols: Int get() = cells.firstOrNull()?.size ?: 0
        fun clue(r: Int, c: Int): Int = cells.getOrNull(r)?.getOrNull(c) ?: 0
        fun isClue(r: Int, c: Int): Boolean = clue(r, c) != 0
    }

    fun parseBoard(canon: JsonObject): Board {
        val outer = canon["cells"] as? JsonArray ?: return Board(emptyList())
        val rows = outer.map { rowEl -> (rowEl as? JsonArray)?.map { (it as? JsonPrimitive)?.intOrNull ?: 0 } ?: emptyList() }
        val cols = rows.firstOrNull()?.size ?: 0
        return Board(rows.map { row -> List(cols) { c -> row.getOrElse(c) { 0 } } })
    }

    fun parseBoard(puzzle: Puzzle): Board = parseBoard(puzzle.canonRepr)

    /** The player's states with every clue cell shaded (web: fromValues + answerStates). */
    fun states(board: Board, userValues: Map<String, Int>): Array<IntArray> =
        Array(board.rows) { r ->
            IntArray(board.cols) { c ->
                if (board.isClue(r, c)) SHADED
                else when (val v = userValues[cellKey(c, r)]) {
                    SHADED, DOT -> v
                    else -> UNSET
                }
            }
        }

    override fun shadeGroup(puzzle: Puzzle, col: Int, row: Int): ShadeGroup? =
        if (parseBoard(puzzle).isClue(row, col)) null else ShadeGroup(listOf(col to row))

    private val ORTHO = listOf(1 to 0, -1 to 0, 0 to 1, 0 to -1)
    private val DIAG = listOf(1 to 1, 1 to -1, -1 to 1, -1 to -1)

    /** Orthogonally connected groups of shaded cells as (row, col) (web: blocks). */
    fun blocks(states: Array<IntArray>): List<List<Pair<Int, Int>>> {
        val rows = states.size
        val cols = states.firstOrNull()?.size ?: 0
        val seen = Array(rows) { BooleanArray(cols) }
        val out = ArrayList<List<Pair<Int, Int>>>()
        for (r in 0 until rows) for (c in 0 until cols) {
            if (states[r][c] != SHADED || seen[r][c]) continue
            seen[r][c] = true
            val block = ArrayList<Pair<Int, Int>>()
            val stack = ArrayDeque<Pair<Int, Int>>()
            stack.addLast(r to c)
            while (stack.isNotEmpty()) {
                val (cr, cc) = stack.removeLast()
                block.add(cr to cc)
                for ((dr, dc) in ORTHO) {
                    val nr = cr + dr
                    val nc = cc + dc
                    if (nr in 0 until rows && nc in 0 until cols && states[nr][nc] == SHADED && !seen[nr][nc]) {
                        seen[nr][nc] = true
                        stack.addLast(nr to nc)
                    }
                }
            }
            out.add(block)
        }
        return out
    }

    /** Equal for two blocks exactly when they have the same size and shape, rotations and reflections included (web: shapeKey). */
    fun shapeKey(cells: List<Pair<Int, Int>>): String {
        var best: String? = null
        for (t in 0 until 8) {
            val pts = cells.map { (r0, c0) ->
                var r = r0
                var c = c0
                if (t and 1 != 0) { val tmp = r; r = c; c = tmp }
                if (t and 2 != 0) r = -r
                if (t and 4 != 0) c = -c
                r to c
            }
            val mr = pts.minOf { it.first }
            val mc = pts.minOf { it.second }
            val key = pts.map { (r, c) -> (r - mr) to (c - mc) }
                .sortedWith(compareBy({ it.first }, { it.second }))
                .joinToString(";") { (r, c) -> "$r,$c" }
            if (best == null || key < best) best = key
        }
        return best ?: ""
    }

    /** For each block, the blocks it touches at a corner (web: cornerNeighbours). */
    fun cornerNeighbours(bs: List<List<Pair<Int, Int>>>): List<Set<Int>> {
        val owner = HashMap<Pair<Int, Int>, Int>()
        bs.forEachIndexed { i, b -> b.forEach { owner[it] = i } }
        return bs.mapIndexed { i, b ->
            val out = HashSet<Int>()
            for ((r, c) in b) for ((dr, dc) in DIAG) {
                val j = owner[r + dr to c + dc]
                if (j != null && j != i) out.add(j)
            }
            out
        }
    }

    /** Each block's chain id (web: chainIds). */
    fun chainIds(bs: List<List<Pair<Int, Int>>>): IntArray {
        val adj = cornerNeighbours(bs)
        val id = IntArray(bs.size) { -1 }
        for (s in bs.indices) {
            if (id[s] >= 0) continue
            id[s] = s
            val stack = ArrayDeque<Int>()
            stack.addLast(s)
            while (stack.isNotEmpty()) {
                val x = stack.removeLast()
                for (y in adj[x]) if (id[y] < 0) {
                    id[y] = s
                    stack.addLast(y)
                }
            }
        }
        return id
    }

    /** Same-shape block pairs in one chain, among [only] when given (web: chainTwins). */
    fun chainTwins(bs: List<List<Pair<Int, Int>>>, only: ((Int) -> Boolean)? = null): List<Pair<Int, Int>> {
        val ids = chainIds(bs)
        val keys = bs.map { shapeKey(it) }
        val out = ArrayList<Pair<Int, Int>>()
        for (i in bs.indices) {
            if (only != null && !only(i)) continue
            for (j in i + 1 until bs.size) {
                if (only != null && !only(j)) continue
                if (ids[i] == ids[j] && keys[i] == keys[j]) out.add(i to j)
            }
        }
        return out
    }

    private fun cluesIn(board: Board, block: List<Pair<Int, Int>>): List<Int> =
        block.map { (r, c) -> board.clue(r, c) }.filter { it != 0 }

    /** The five rules (web: validateChainBlock). */
    fun solved(board: Board, states: Array<IntArray>): Boolean {
        val bs = blocks(states)
        if (bs.isEmpty()) return false
        for (b in bs) {
            val clues = cluesIn(board, b)
            if (clues.size != 1) return false
            if (clues[0] > 0 && b.size != clues[0]) return false
        }
        if (cornerNeighbours(bs).any { it.isEmpty() }) return false
        return chainTwins(bs).isEmpty()
    }

    /** Cells (row, col) of blocks the decided cells already break, for Errors: On (web: brokenCells). */
    fun brokenCells(board: Board, userValues: Map<String, Int>): Set<Pair<Int, Int>> {
        val s = states(board, userValues)
        val rows = board.rows
        val cols = board.cols
        fun inside(r: Int, c: Int) = r in 0 until rows && c in 0 until cols
        val bs = blocks(s)
        val out = HashSet<Pair<Int, Int>>()
        val closed = bs.map { b ->
            b.all { (r, c) -> ORTHO.all { (dr, dc) -> !inside(r + dr, c + dc) || s[r + dr][c + dc] != UNSET } }
        }
        bs.forEachIndexed { i, b ->
            val clues = cluesIn(board, b)
            val n = if (clues.size == 1) clues[0] else 0
            val set = b.toSet()
            val lonely = closed[i] && b.all { (r, c) ->
                DIAG.all { (dr, dc) ->
                    val nr = r + dr
                    val nc = c + dc
                    !inside(nr, nc) || (nr to nc) in set || s[nr][nc] == DOT
                }
            }
            if (clues.size > 1 ||
                (n > 0 && b.size > n) ||
                (closed[i] && (clues.isEmpty() || (n > 0 && b.size < n))) ||
                lonely
            ) {
                out.addAll(b)
            }
        }
        for ((i, j) in chainTwins(bs) { closed[it] }) {
            out.addAll(bs[i])
            out.addAll(bs[j])
        }
        return out
    }

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject {
        val states = states(parseBoard(puzzle), userValues)
        return JsonObject(mapOf("states" to JsonArray(states.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })))
    }

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> {
        val board = parseBoard(puzzle)
        val states = answer["states"] as? JsonArray ?: return emptyMap()
        val out = HashMap<String, Int>()
        states.forEachIndexed { r, rowEl ->
            (rowEl as? JsonArray)?.forEachIndexed { c, el ->
                val v = (el as? JsonPrimitive)?.intOrNull
                if (!board.isClue(r, c) && (v == SHADED || v == DOT)) out[cellKey(c, r)] = v
            }
        }
        return out
    }

    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? {
        val board = parseBoard(puzzle)
        val states = SolutionCheck.grid(puzzle.solutionRepr?.get("states"), board.rows, board.cols) ?: return null
        return SolutionCheck.matches(userValues, SolutionCheck.onOff(states, "", SHADED, DOT, rowFirst = false))
    }

    /** Non-clue cells shaded or dotted, over all non-clue cells (web: chainBlockProgress). */
    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val board = parseBoard(puzzle)
        val states = states(board, userValues)
        var total = 0
        var decided = 0
        for (r in 0 until board.rows) for (c in 0 until board.cols) {
            if (board.isClue(r, c)) continue
            total++
            if (states[r][c] != UNSET) decided++
        }
        return if (total == 0) 0.0 else decided.toDouble() / total * 100.0
    }

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val board = parseBoard(puzzle)
        return board.rows > 0 && board.cols > 0 && solved(board, states(board, userValues))
    }
}
