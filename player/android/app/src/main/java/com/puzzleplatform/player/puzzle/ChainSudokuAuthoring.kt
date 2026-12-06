package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.ChainSudokuEngine.Dir
import com.puzzleplatform.player.puzzle.ChainSudokuEngine.Links
import com.puzzleplatform.player.puzzle.ChainSudokuEngine.Slot
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * A chain sudoku being reviewed in the Admin screen: the board's side N, the givens as
 * "col,row" -> digit (the map the player board renders, so every cell stays editable on
 * an all-zero preview canon) and the link styles.
 */
data class ChainSudokuDraft(
    val size: Int = ChainSudokuEngine.DEFAULT_SIZE,
    val givens: Map<String, Int> = emptyMap(),
    val links: Links = Links.empty(size),
)

/**
 * Pure mapping and checks for authoring chain sudoku (type 53), the Android analog of
 * the web ChainSudokuEditor. Links cycle freely (none -> black -> grey -> white); a cell
 * with links of two styles, a cell in no chain or a chain that isn't N cells is a format
 * problem (port of the solver's chainSudokuFormatProblems, which the API enforces).
 * Repeated givens and an empty board are overridable warnings.
 */
object ChainSudokuAuthoring {
    const val PUZZLE_TYPE = 53

    fun draftFromCanon(canon: JsonObject): ChainSudokuDraft {
        val n = ChainSudokuEngine.size(canon).coerceIn(ChainSudokuEngine.MIN_SIZE, ChainSudokuEngine.MAX_SIZE)
        val hints = UnequalSudokuEngine.parseGrid(canon["hints"], n, n)
        val givens = buildMap {
            for (r in 0 until n) for (c in 0 until n) if (hints[r][c] in 1..n) put("$c,$r", hints[r][c])
        }
        // parseLinks reads the canon's own size; re-read at the clamped one.
        val links = ChainSudokuEngine.parseLinks(
            JsonObject(canon + ("hints" to grid(List(n) { List(n) { 0 } }))),
        )
        return ChainSudokuDraft(size = n, givens = givens, links = links)
    }

    fun canonFromDraft(draft: ChainSudokuDraft): JsonObject {
        val n = draft.size
        return JsonObject(
            mapOf(
                "hints" to grid(List(n) { r -> List(n) { c -> draft.givens["$c,$r"]?.takeIf { it in 1..n } ?: 0 } }),
                "links" to JsonObject(Dir.entries.associate { it.key to grid(draft.links.grids.getValue(it)) }),
            ),
        )
    }

    /** The board to review on: the draft's links with all-zero hints, so no cell is locked. */
    fun previewPuzzle(draft: ChainSudokuDraft): Puzzle = Puzzle(
        id = "admin-chain-sudoku-draft-${draft.size}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "chain-sudoku",
        puzzleTypeJpLabel = "数鎖数独",
        difficulty = 1,
        width = draft.size,
        height = draft.size,
        canonRepr = canonFromDraft(draft.copy(givens = emptyMap())),
    )

    /** Set (1-N) or clear (null) the given at "col,row". */
    fun setGiven(draft: ChainSudokuDraft, cell: String, digit: Int?): ChainSudokuDraft =
        draft.copy(givens = if (digit != null && digit in 1..draft.size) draft.givens + (cell to digit) else draft.givens - cell)

    /** Cycle a link: none -> black -> grey -> white -> none. */
    fun cycleLink(draft: ChainSudokuDraft, slot: Slot): ChainSudokuDraft {
        val (rows, cols) = ChainSudokuEngine.shape(slot.dir, draft.size)
        if (slot.r !in 0 until rows || slot.c !in 0 until cols) return draft
        return draft.copy(links = draft.links.with(slot, (draft.links.at(slot) + 1) % 4))
    }

    /**
     * The link slot a fractional tap (in slot units: one square plus a gap) lands on, or
     * null for a cell tap. Within [zone] of one interior slot boundary it is that side
     * gap's link; within [zone] of a corner (two boundaries) it is the diagonal the tap
     * is nearer: `\` when it is above-left or below-right of the corner, else `/`.
     */
    fun slotAt(fc: Float, fr: Float, n: Int, zone: Float = 0.24f): Slot? {
        val col = fc.toInt().coerceIn(0, n - 1)
        val row = fr.toInt().coerceIn(0, n - 1)
        // The nearest interior boundary on each axis: its index (1..n-1) and offset.
        fun nearest(f: Float, i: Int): Pair<Int, Float>? {
            val frac = f - i
            return when {
                frac < 0.5f && i > 0 -> i to frac
                frac >= 0.5f && i < n - 1 -> (i + 1) to (frac - 1f)
                else -> null
            }
        }
        val bx = nearest(fc, col)?.takeIf { kotlin.math.abs(it.second) < zone }
        val by = nearest(fr, row)?.takeIf { kotlin.math.abs(it.second) < zone }
        return when {
            bx != null && by != null -> {
                val (c, ox) = bx
                val (r, oy) = by
                Slot(if (ox * oy >= 0f) Dir.DR else Dir.DL, r - 1, c - 1)
            }
            bx != null -> Slot(Dir.H, row, bx.first - 1)
            by != null -> Slot(Dir.V, by.first - 1, col)
            else -> null
        }
    }

    /** The draft on an N x N board: the top-left givens and links kept. */
    fun resize(draft: ChainSudokuDraft, n: Int): ChainSudokuDraft {
        val size = n.coerceIn(ChainSudokuEngine.MIN_SIZE, ChainSudokuEngine.MAX_SIZE)
        val givens = draft.givens.filter { (key, v) ->
            val (c, r) = key.split(",").map { it.toInt() }
            c < size && r < size && v in 1..size
        }
        val links = Links(Dir.entries.associateWith { dir ->
            val (rows, cols) = ChainSudokuEngine.shape(dir, size)
            List(rows) { r -> List(cols) { c -> draft.links.at(Slot(dir, r, c)) } }
        })
        return ChainSudokuDraft(size, givens, links)
    }

    /** Cells ("col,row") with links of two styles. */
    fun mixedCells(draft: ChainSudokuDraft): Set<String> = styleCounts(draft).filterValues { it > 1 }.keys

    /** Cells ("col,row") with no link. */
    fun looseCells(draft: ChainSudokuDraft): Set<String> {
        val linked = styleCounts(draft).keys
        return buildSet {
            for (r in 0 until draft.size) for (c in 0 until draft.size) if ("$c,$r" !in linked) add("$c,$r")
        }
    }

    /** Size of the (first) chain holding each cell, `[row][col]`; 0 for a cell in no chain. */
    fun chainSizes(draft: ChainSudokuDraft): Array<IntArray> {
        val n = draft.size
        val sizes = Array(n) { IntArray(n) }
        for (chain in ChainSudokuEngine.chains(draft.links, n)) {
            for (id in chain.cells) if (sizes[id / n][id % n] == 0) sizes[id / n][id % n] = chain.cells.size
        }
        return sizes
    }

    private fun styleCounts(draft: ChainSudokuDraft): Map<String, Int> {
        val n = draft.size
        val styles = HashMap<String, MutableSet<Int>>()
        for (chain in ChainSudokuEngine.chains(draft.links, n)) {
            for (id in chain.cells) styles.getOrPut("${id % n},${id / n}") { mutableSetOf() }.add(chain.style)
        }
        return styles.mapValues { it.value.size }
    }

    /**
     * Problems that block creating the question: port of the solver's
     * chainSudokuFormatProblems (the web editor's list and the API's semanticChecks[53]).
     */
    fun formatProblems(draft: ChainSudokuDraft): List<String> {
        val n = draft.size
        val wrong = ChainSudokuEngine.chains(draft.links, n).filter { it.cells.size != n }
        return buildList {
            if (mixedCells(draft).isNotEmpty()) add("A cell has links of two different styles")
            if (looseCells(draft).isNotEmpty()) add("Every cell must be linked into a chain")
            if (wrong.isNotEmpty()) {
                val sizes = wrong.joinToString(", ") { it.cells.size.toString() }
                add("Every chain must have $n cells (now ${if (wrong.size == 1) "one has" else "some have"} $sizes)")
            }
        }
    }

    /** Format problems plus overridable misread warnings: the list that turns a batch tile red. */
    fun problems(draft: ChainSudokuDraft): List<String> {
        val n = draft.size
        val repeats = ChainSudokuEngine.conflicts(
            ChainSudokuEngine.grid(Array(n) { IntArray(n) }, draft.givens),
            ChainSudokuEngine.chains(draft.links, n),
        )
        return buildList {
            addAll(formatProblems(draft))
            if (repeats.isNotEmpty()) add("${repeats.size} givens repeat a digit in a row, column or chain (red on the board).")
            if (draft.givens.isEmpty()) add("No givens.")
        }
    }

    private fun grid(rows: List<List<Int>>): JsonArray =
        JsonArray(rows.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })
}
