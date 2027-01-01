package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.OreDangoEngine.Board
import com.puzzleplatform.player.puzzle.OreDangoEngine.Point
import kotlinx.serialization.json.JsonObject

/**
 * Pure helpers for authoring an Ore Dango question in the Admin screen, the analog of
 * frontend/src/components/OreDangoEditor.tsx: tap a lattice point to cycle empty ->
 * circle -> 0..9 -> empty, drag from point to point to toggle the straight line between
 * them (ending on an empty point bends it), add or remove rows and columns at the edges. The draft is the engine's [Board].
 *
 * [formatProblemCells] ports oreDangoFormatProblems (the API rejects them, so they block
 * saving); [warningCells] ports oreDangoWarnings (overridable misreads).
 *
 * Kept free of Android/Compose types so it's unit-testable.
 */
object OreDangoAuthoring {

    const val PUZZLE_TYPE = 58
    const val MAX_EDIT_CLUE = 9

    /** Read a canon into a draft; a missing clue grid reads as no numbers. */
    fun draftFromCanon(canon: JsonObject): Board {
        val raw = OreDangoEngine.boardFromCanon(canon)
        val clues = raw.clues.ifEmpty { raw.circles.map { row -> row.map { -1 } } }
        return raw.copy(clues = clues)
    }

    fun canonFromDraft(draft: Board): JsonObject = OreDangoEngine.canonOf(draft)

    /** A throwaway puzzle carrying [draft] as its canon, for the review board (id keys its zoom). */
    fun previewPuzzle(draft: Board): Puzzle = Puzzle(
        id = "admin-ore-dango-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "ore-dango",
        puzzleTypeJpLabel = "おれだんご",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    private fun List<List<Int>>.with(r: Int, c: Int, v: Int) =
        mapIndexed { i, row -> if (i != r) row else row.mapIndexed { j, old -> if (j == c) v else old } }

    /** Port of cyclePoint: empty -> circle -> 0 -> ... -> 9 -> empty; emptying drops its lines. */
    fun cyclePoint(draft: Board, row: Int, col: Int): Board {
        if (!draft.onBoard(row, col)) return draft
        val clue = draft.clueAt(row, col)
        return when {
            !draft.isCircle(row, col) -> draft.copy(circles = draft.circles.with(row, col, 1), clues = draft.clues.with(row, col, -1))
            clue < MAX_EDIT_CLUE -> draft.copy(clues = draft.clues.with(row, col, clue + 1))
            else -> draft.copy(
                circles = draft.circles.with(row, col, 0),
                clues = draft.clues.with(row, col, -1),
                links = draft.links.filter { l -> !((l[0] == row && l[1] == col) || (l[2] == row && l[3] == col)) },
            )
        }
    }

    private val linkOrder = compareBy<List<Int>>({ it[0] }, { it[1] }, { it[2] }, { it[3] })

    /** Port of toggleLink: unchanged unless the line is straight; it may end on an empty point, to bend there. */
    fun toggleLink(draft: Board, a: Point, b: Point): Board {
        if (OreDangoEngine.stepOf(a, b) == null || !draft.onBoard(a.r, a.c) || !draft.onBoard(b.r, b.c)) return draft
        val norm = OreDangoEngine.normLink(a, b)
        val links = if (norm in draft.links) draft.links - listOf(norm).toSet() else draft.links + listOf(norm)
        return draft.copy(links = links.sortedWith(linkOrder))
    }

    private fun shifted(draft: Board, circles: List<List<Int>>, clues: List<List<Int>>, dr: Int, dc: Int): Board =
        draft.copy(
            circles = circles,
            clues = clues,
            links = draft.links.map { listOf(it[0] + dr, it[1] + dc, it[2] + dr, it[3] + dc) },
        )

    /** A blank row of circles at the top or bottom. */
    fun addRow(draft: Board, top: Boolean = false): Board =
        shifted(draft, draft.circles.plusEdgeRow(top, draft.cols, 1), draft.clues.plusEdgeRow(top, draft.cols, -1), if (top) 1 else 0, 0)

    fun addCol(draft: Board, left: Boolean = false): Board =
        shifted(draft, draft.circles.plusEdgeCol(left, 1), draft.clues.plusEdgeCol(left, -1), 0, if (left) 1 else 0)

    /** Drop row [row] and the lines touching it; lines crossing it are dropped too. Keeps two rows. */
    fun removeRow(draft: Board, row: Int): Board {
        if (draft.rows <= 2 || row !in 0 until draft.rows) return draft
        val links = draft.links
            .filter { l -> OreDangoEngine.pointsOf(l).none { it.r == row } && l[0] != row && l[2] != row }
            .map { l -> listOf(if (l[0] > row) l[0] - 1 else l[0], l[1], if (l[2] > row) l[2] - 1 else l[2], l[3]) }
        return draft.copy(
            circles = draft.circles.filterIndexed { i, _ -> i != row },
            clues = draft.clues.filterIndexed { i, _ -> i != row },
            links = links,
        )
    }

    fun removeCol(draft: Board, col: Int): Board {
        if (draft.cols <= 2 || col !in 0 until draft.cols) return draft
        val links = draft.links
            .filter { l -> OreDangoEngine.pointsOf(l).none { it.c == col } && l[1] != col && l[3] != col }
            .map { l -> listOf(l[0], if (l[1] > col) l[1] - 1 else l[1], l[2], if (l[3] > col) l[3] - 1 else l[3]) }
        return draft.copy(
            circles = draft.circles.map { r -> r.filterIndexed { i, _ -> i != col } },
            clues = draft.clues.map { r -> r.filterIndexed { i, _ -> i != col } },
            links = links,
        )
    }

    data class Problem(val message: String, val cells: List<Point> = emptyList())

    private fun label(p: Point) = "R${p.r + 1}C${p.c + 1}"

    /** Port of oreDangoFormatProblems: the API rejects these, so they block saving. */
    fun formatProblemCells(draft: Board): List<Problem> {
        val rows = draft.rows
        val cols = draft.cols
        if (rows == 0 || cols == 0 || draft.circles.any { it.size != cols }) return listOf(Problem("The circles grid isn't rectangular"))
        if (draft.clues.size != rows || draft.clues.any { it.size != cols }) {
            return listOf(Problem("The numbers grid isn't ${rows}x$cols like the circles"))
        }
        val out = mutableListOf<Problem>()
        for (r in 0 until rows) for (c in 0 until cols) {
            if (draft.clues[r][c] >= 0 && !draft.isCircle(r, c)) {
                out += Problem("Number ${draft.clues[r][c]} at ${label(Point(r, c))} has no circle", listOf(Point(r, c)))
            }
        }
        val degree = LinkedHashMap<Point, Int>()
        val seenLinks = HashSet<List<Int>>()
        val usedSteps = HashSet<List<Int>>()
        val good = mutableListOf<List<Int>>()
        for (link in draft.links) {
            val a = Point(link[0], link[1])
            val b = Point(link[2], link[3])
            val name = "Line ${label(a)}–${label(b)}"
            fun on(p: Point) = draft.onBoard(p.r, p.c)
            fun circle(p: Point) = draft.isCircle(p.r, p.c)
            if (!on(a) || !on(b)) {
                out += Problem("$name leaves the board", listOf(a, b).filter(::on)); continue
            }
            if (OreDangoEngine.stepOf(a, b) == null) {
                out += Problem("$name isn't across, down or at 45°", listOf(a, b)); continue
            }
            val pts = OreDangoEngine.pointsOf(link)
            val through = pts.subList(1, pts.size - 1).filter(::circle)
            if (through.isNotEmpty()) {
                out += Problem("$name passes through the circle at ${label(through[0])}", through); continue
            }
            val norm = OreDangoEngine.normLink(a, b)
            if (!seenLinks.add(norm)) {
                out += Problem("$name is drawn twice", listOf(a, b)); continue
            }
            val steps = (0 until pts.size - 1).map { OreDangoEngine.normLink(pts[it], pts[it + 1]) }
            if (steps.any { it in usedSteps }) {
                out += Problem("$name overlaps another line", listOf(a, b)); continue
            }
            usedSteps += steps
            good += norm
            for (p in listOf(a, b)) degree[p] = (degree[p] ?: 0) + 1
        }
        for ((p, d) in degree) {
            val circle = draft.isCircle(p.r, p.c)
            if (d > 2) {
                out += Problem("The ${if (circle) "circle" else "empty point"} at ${label(p)} has $d lines (a skewer can't branch)", listOf(p))
            } else if (d == 1 && !circle) {
                out += Problem("The line to the empty point ${label(p)} stops there (it must go on to a circle)", listOf(p))
            }
        }
        if (degree.values.any { it > 2 }) return out

        for (group in OreDangoEngine.components(draft, good)) {
            val inGroup = group.toSet()
            val edges = good.count { Point(it[0], it[1]) in inGroup }
            if (edges >= group.size) {
                out += Problem("The skewer through ${label(group[0])} closes into a loop", group); continue
            }
            val numbers = group.map { draft.clues[it.r][it.c] }.filter { it >= 0 }.distinct()
            if (numbers.size > 1) {
                out += Problem(
                    "The skewer through ${label(group[0])} has different numbers (${numbers.joinToString(", ")})",
                    group.filter { draft.clues[it.r][it.c] >= 0 },
                )
            }
        }
        return out
    }

    fun formatProblems(draft: Board): List<String> = formatProblemCells(draft).map { it.message }

    /** Port of oreDangoWarnings: no numbers, or a number larger than its skewer. */
    fun warningCells(draft: Board): List<Problem> {
        if (formatProblemCells(draft).isNotEmpty()) return emptyList()
        val out = mutableListOf<Problem>()
        if (draft.clues.none { row -> row.any { it >= 0 } }) out += Problem("No numbers")
        for (skewer in OreDangoEngine.skewers(draft)) {
            for (p in skewer) {
                val n = draft.clues[p.r][p.c]
                if (n > skewer.size) out += Problem("Number $n at ${label(p)} is more than its skewer's ${skewer.size} circles", listOf(p))
            }
        }
        return out
    }

    /** Everything that turns a batch tile red: the format problems, then misread warnings. */
    fun problems(draft: Board): List<String> = formatProblems(draft) + warningCells(draft).map { it.message }

    /** Lattice points (row, col) to mark on the review board. */
    fun problemCells(draft: Board): Set<Pair<Int, Int>> =
        (formatProblemCells(draft) + warningCells(draft)).flatMap { it.cells }.map { it.r to it.c }.toSet()
}
