package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.NikuzukeEngine.Board
import com.puzzleplatform.player.puzzle.NikuzukeEngine.Cell
import com.puzzleplatform.player.puzzle.NikuzukeEngine.Segment
import kotlinx.serialization.json.JsonObject

/**
 * Pure helpers for authoring a Nikuzuke question in the Admin screen, the analog of
 * frontend/src/components/NikuzukeEditor.tsx: type a cell's clue, toggle skeleton segments
 * between 8-neighbouring cells, add or delete rows and columns. The draft is the engine's
 * [Board]; edits rewrite the skeletons with [NikuzukeEngine.segmentsToPaths], as the web
 * editor does. [formatProblems] ports nikuzukeFormatProblems (the API rejects them);
 * [problems] adds the overridable misread warnings (nikuzukeWarnings).
 *
 * Kept free of Android/Compose types so it's unit-testable.
 */
object NikuzukeAuthoring {

    const val PUZZLE_TYPE = 54

    /** Read a canon into a draft, padding ragged rows with blanks and negatives to blank. */
    fun draftFromCanon(canon: JsonObject): Board {
        val raw = NikuzukeEngine.boardFromCanon(canon)
        val cols = raw.cells.maxOfOrNull { it.size } ?: 0
        return raw.copy(cells = raw.cells.map { row -> row.map { maxOf(it, 0) } + List(cols - row.size) { 0 } })
    }

    fun canonFromDraft(draft: Board): JsonObject = NikuzukeEngine.canonOf(draft)

    /** A throwaway puzzle carrying [draft] as its canon, for the review board (id keys its zoom). */
    fun previewPuzzle(draft: Board): Puzzle = Puzzle(
        id = "admin-nikuzuke-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "nikuzuke",
        puzzleTypeJpLabel = "にくづけ",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    /** Set the clue at (col, row): a positive number, or null / anything else to clear. */
    fun setClue(draft: Board, col: Int, row: Int, clue: Int?): Board {
        if (row !in 0 until draft.rows || col !in 0 until draft.cols) return draft
        val value = if (clue != null && clue > 0) clue else 0
        return draft.copy(cells = draft.cells.mapIndexed { r, line ->
            if (r != row) line else line.mapIndexed { c, old -> if (c == col) value else old }
        })
    }

    /** Parse a typed clue: digits; blank -> null (no clue). */
    fun parseClue(text: String): Int? = text.filter { it.isDigit() }.take(3).toIntOrNull()

    private fun withSegments(draft: Board, segments: Collection<Segment>): Board =
        draft.copy(skeletons = NikuzukeEngine.segmentsToPaths(segments))

    /** Add the segment between two 8-neighbouring cells, or remove it if present (port of toggleSegment). */
    fun toggleSegment(draft: Board, a: Cell, b: Cell): Board {
        if (!draft.onBoard(a) || !draft.onBoard(b) || !NikuzukeEngine.isStep(a, b)) return draft
        val s = Segment.of(a, b)
        val segs = NikuzukeEngine.segments(draft)
        return withSegments(draft, if (s in segs) segs - s else segs + s)
    }

    /** [cells] as the new grid with every segment moved by (dr, dc) (a line added at the top / left). */
    private fun shifted(draft: Board, cells: List<List<Int>>, dr: Int, dc: Int): Board {
        val moved = NikuzukeEngine.segments(draft).map {
            Segment.of(Cell(it.a.r + dr, it.a.c + dc), Cell(it.b.r + dr, it.b.c + dc))
        }
        return withSegments(draft.copy(cells = cells), moved)
    }

    fun addRow(draft: Board, top: Boolean = false): Board =
        shifted(draft, draft.cells.plusEdgeRow(top, draft.cols, 0), if (top) 1 else 0, 0)

    fun addCol(draft: Board, left: Boolean = false): Board =
        shifted(draft, draft.cells.plusEdgeCol(left, 0), 0, if (left) 1 else 0)

    /** Drop row [row] (a parser's phantom line) and the segments touching it. Keeps at least one row. */
    fun removeRow(draft: Board, row: Int): Board {
        if (draft.rows <= 1 || row !in 0 until draft.rows) return draft
        val cells = draft.cells.filterIndexed { i, _ -> i != row }
        val segs = NikuzukeEngine.segments(draft).filter { it.a.r != row && it.b.r != row }.map { s ->
            fun m(p: Cell) = if (p.r > row) Cell(p.r - 1, p.c) else p
            Segment.of(m(s.a), m(s.b))
        }.filter { NikuzukeEngine.isStep(it.a, it.b) }
        return withSegments(draft.copy(cells = cells), segs)
    }

    fun removeCol(draft: Board, col: Int): Board {
        if (draft.cols <= 1 || col !in 0 until draft.cols) return draft
        val cells = draft.cells.map { r -> r.filterIndexed { i, _ -> i != col } }
        val segs = NikuzukeEngine.segments(draft).filter { it.a.c != col && it.b.c != col }.map { s ->
            fun m(p: Cell) = if (p.c > col) Cell(p.r, p.c - 1) else p
            Segment.of(m(s.a), m(s.b))
        }.filter { NikuzukeEngine.isStep(it.a, it.b) }
        return withSegments(draft.copy(cells = cells), segs)
    }

    data class Problem(val message: String, val cells: List<Cell> = emptyList())

    private fun label(p: Cell) = "R${p.r + 1}C${p.c + 1}"

    /** Skeleton group per cell a skeleton passes through. */
    private fun groups(draft: Board): Map<Cell, Int> {
        val segs = NikuzukeEngine.segments(draft)
        val index = LinkedHashMap<Cell, Int>()
        for (s in segs) {
            index.getOrPut(s.a) { index.size }
            index.getOrPut(s.b) { index.size }
        }
        val parent = IntArray(index.size) { it }
        fun find(x: Int): Int {
            var y = x
            while (parent[y] != y) y = parent[y]
            return y
        }
        for (s in segs) parent[find(index.getValue(s.a))] = find(index.getValue(s.b))
        return index.mapValues { find(it.value) }
    }

    /** Port of nikuzukeFormatProblems: the API rejects these, so they block saving. */
    fun formatProblemCells(draft: Board): List<Problem> {
        val out = mutableListOf<Problem>()
        val cols = draft.cols
        draft.cells.forEachIndexed { r, row ->
            if (row.size != cols) out.add(Problem("Row ${r + 1} has ${row.size} cells, not $cols"))
            row.forEachIndexed { c, v -> if (v < 0) out.add(Problem("R${r + 1}C${c + 1}: $v is not a clue", listOf(Cell(r, c)))) }
        }
        val seen = HashSet<Segment>()
        draft.skeletons.forEachIndexed { i, path ->
            if (path.size < 2) out.add(Problem("Skeleton ${i + 1} has fewer than two cells"))
            for (p in path) if (!draft.onBoard(p)) out.add(Problem("Skeleton ${i + 1} leaves the board at ${label(p)}"))
            for (j in 1 until path.size) {
                val a = path[j - 1]
                val b = path[j]
                if (!NikuzukeEngine.isStep(a, b)) {
                    out.add(Problem("Skeleton ${i + 1} jumps from ${label(a)} to ${label(b)}", listOf(a, b).filter(draft::onBoard)))
                    continue
                }
                if (!seen.add(Segment.of(a, b))) out.add(Problem("The segment ${label(a)}-${label(b)} is drawn twice", listOf(a, b)))
            }
        }
        if (out.isNotEmpty()) return out

        val group = groups(draft)
        for ((s, t) in NikuzukeEngine.crossings(NikuzukeEngine.segments(draft))) {
            if (group[s.a] == group[t.a]) {
                out.add(Problem("A skeleton crosses itself at ${label(s.a)}-${label(s.b)}", listOf(s.a, s.b, t.a, t.b)))
            }
        }
        val cluesBy = LinkedHashMap<Int, MutableList<Cell>>()
        for ((p, g) in group) if (draft.clueAt(p.r, p.c) > 0) cluesBy.getOrPut(g) { mutableListOf() }.add(p)
        for (clues in cluesBy.values) {
            if (clues.size > 1) {
                out.add(Problem("One skeleton passes through ${clues.size} clues (${clues.joinToString(", ") { label(it) }})", clues))
            }
        }
        return out
    }

    fun formatProblems(draft: Board): List<String> = formatProblemCells(draft).map { it.message }

    /** Port of nikuzukeWarnings: suspicious but saveable once overridden. */
    fun warningCells(draft: Board): List<Problem> {
        val clues = draft.cells.flatten().filter { it > 0 }
        if (clues.isEmpty()) return listOf(Problem("No clues"))
        val out = mutableListOf<Problem>()
        val total = draft.rows * draft.cols
        if (clues.sum() != total) out.add(Problem("The clues add up to ${clues.sum()}, not the $total cells of the board"))
        val group = groups(draft)
        val sizes = group.values.groupingBy { it }.eachCount()
        for ((p, g) in group) {
            val v = draft.clueAt(p.r, p.c)
            val size = sizes.getValue(g)
            if (v in 1 until size) out.add(Problem("${label(p)}: $v is smaller than its skeleton's $size cells", listOf(p)))
        }
        return out
    }

    /** Everything that turns a batch tile red: the format problems, then misread warnings. */
    fun problems(draft: Board): List<String> {
        if (draft.rows == 0 || draft.cols == 0) return listOf("No cells")
        return formatProblems(draft) + warningCells(draft).map { it.message }
    }

    /** Cells (row, col) to mark on the review board. */
    fun problemCells(draft: Board): Set<Pair<Int, Int>> =
        (formatProblemCells(draft) + warningCells(draft)).flatMap { it.cells }.map { it.r to it.c }.toSet()
}
