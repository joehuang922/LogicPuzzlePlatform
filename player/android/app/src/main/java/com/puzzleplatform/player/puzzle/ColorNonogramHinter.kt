package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.ColorNonogramEngine.Run
import com.puzzleplatform.player.puzzle.NonogramHinter.Line
import com.puzzleplatform.player.puzzle.NonogramHinter.Placement
import com.puzzleplatform.player.puzzle.NonogramHinter.Step

/**
 * Offline Color Nonogram hints and the exact line solver behind them: the Kotlin port of
 * player/solver/src/plugins/color-nonogram (model.ts `analyzeLine` / `propagate`, board.ts,
 * techniques.ts); keep the two in step.
 *
 * Steps are [NonogramHinter]'s, with marks of this type as placement values (a color, or
 * [ColorNonogramEngine.CROSSED]). They take the player's marks as correct.
 *
 * A cell is a bitmask of the values it can still take: bit 0 empty, bit c palette color c.
 */
object ColorNonogramHinter {

    private const val EMPTY_BIT = 1

    private fun isSettled(mask: Int) = mask != 0 && (mask and (mask - 1)) == 0

    private fun valueOf(mask: Int) = 31 - Integer.numberOfLeadingZeros(mask)

    private fun toClient(value: Int) = if (value == 0) ColorNonogramEngine.CROSSED else value

    private fun maskOfMark(mark: Int, full: Int): Int = when {
        mark == ColorNonogramEngine.CROSSED -> EMPTY_BIT
        mark > 0 && (1 shl mark) and full != 0 -> 1 shl mark
        else -> full
    }

    /** The values left in a mask, colors before empty. */
    private fun valuesIn(mask: Int): List<Int> =
        (1..31).filter { mask and (1 shl it) != 0 } + if (mask and EMPTY_BIT != 0) listOf(0) else emptyList()

    /** [masks]: per cell, the values some fitting arrangement gives it; [first] / [last]: per run, where it can start. */
    class LineResult(val masks: IntArray, val first: IntArray, val last: IntArray)

    /**
     * Every arrangement of [runs] that fits the cell masks, summed up; null when none does.
     * Dynamic programming over "runs 0..j-1 are placed and run j may start at i"; a run
     * takes a separator after it only when the next run has its color.
     */
    fun analyzeLine(cells: IntArray, runs: List<Run>): LineResult? {
        val n = cells.size
        val k = runs.size
        // blocked[color][i] = cells among 0..i-1 that can't be that color.
        val blocked = runs.map { it.color }.distinct().associateWith { color ->
            IntArray(n + 1).also { acc -> for (i in 0 until n) acc[i + 1] = acc[i] + if (cells[i] and (1 shl color) != 0) 0 else 1 }
        }
        val separated = BooleanArray(k) { it + 1 < k && runs[it + 1].color == runs[it].color }
        fun place(j: Int, i: Int): Int {
            val end = i + runs[j].count
            if (end > n) return -1
            val acc = blocked.getValue(runs[j].color)
            if (acc[end] != acc[i]) return -1
            if (!separated[j]) return end
            return if (end < n && cells[end] and EMPTY_BIT != 0) end + 1 else -1
        }

        val feasible = Array(k + 1) { BooleanArray(n + 1) }
        feasible[k][n] = true
        for (j in k downTo 0) for (i in n downTo 0) {
            if (i < n && cells[i] and EMPTY_BIT != 0 && feasible[j][i + 1]) {
                feasible[j][i] = true
            } else if (j < k) {
                val next = place(j, i)
                if (next >= 0 && feasible[j + 1][next]) feasible[j][i] = true
            }
        }
        if (!feasible[0][0]) return null

        val masks = IntArray(n)
        val first = IntArray(k) { -1 }
        val last = IntArray(k) { -1 }
        val reach = Array(k + 1) { BooleanArray(n + 1) }
        reach[0][0] = true
        for (j in 0..k) {
            var covered = 0 // cells before this one already carry run j's color
            for (i in 0..n) {
                if (!reach[j][i]) continue
                if (i < n && cells[i] and EMPTY_BIT != 0 && feasible[j][i + 1]) {
                    masks[i] = masks[i] or EMPTY_BIT
                    reach[j][i + 1] = true
                }
                if (j == k) continue
                val next = place(j, i)
                if (next < 0 || !feasible[j + 1][next]) continue
                if (first[j] < 0) first[j] = i
                last[j] = i
                val end = i + runs[j].count
                for (x in maxOf(i, covered) until end) masks[x] = masks[x] or (1 shl runs[j].color)
                covered = end
                if (separated[j]) masks[end] = masks[end] or EMPTY_BIT
                reach[j + 1][next] = true
            }
        }
        return LineResult(masks, first, last)
    }

    /**
     * Per run of a line of marks: ERROR for all when no arrangement fits, SATISFIED once a
     * run has one possible place and is painted there.
     */
    fun lineStatus(marks: IntArray, runs: List<Run>, colors: Int): List<NonogramEngine.ClueStatus> {
        val full = (1 shl (colors + 1)) - 1
        val solved = analyzeLine(IntArray(marks.size) { maskOfMark(marks[it], full) }, runs)
            ?: return runs.map { NonogramEngine.ClueStatus.ERROR }
        return runs.mapIndexed { j, run ->
            val at = solved.first[j]
            val done = at == solved.last[j] && (at until at + run.count).all { marks[it] == run.color }
            if (done) NonogramEngine.ClueStatus.SATISFIED else NonogramEngine.ClueStatus.NORMAL
        }
    }

    // -- hints --------------------------------------------------------------------------

    fun nextHint(puzzle: Puzzle, userValues: Map<String, Int>): Step? =
        nextHint(ColorNonogramEngine.parseBoard(puzzle), userValues)

    fun nextHint(board: ColorNonogramEngine.Board, userValues: Map<String, Int>): Step? {
        val b = HintBoard(board, userValues)
        return lineContradiction(b) ?: lineComplete(b) ?: lineOverlap(b) ?: lineEmpties(b) ?: crossingColors(b) ?: twoLines(b)
    }

    /** The first unmarked cell, from the stored solution; null without one. */
    fun reveal(puzzle: Puzzle, userValues: Map<String, Int>): Step? =
        reveal(ColorNonogramEngine.parseBoard(puzzle), userValues, ColorNonogramEngine.parseSolution(puzzle))

    fun reveal(board: ColorNonogramEngine.Board, userValues: Map<String, Int>, solution: Array<IntArray>?): Step? {
        if (solution == null) return null
        val b = HintBoard(board, userValues)
        val id = b.state.indices.firstOrNull { !isSettled(b.state[it]) } ?: return null
        val want = solution[id / b.cols][id % b.cols]
        return Step(
            "reveal", b.cellLines(id), listOf(Placement(id, toClient(want))),
            "No simple next step was found, so here's one cell from the solution: ${b.cellLabel(id)} is ${b.valueLabel(want)}.",
            6,
        )
    }

    private fun lineContradiction(b: HintBoard): Step? {
        val l = b.solved.indexOfFirst { it == null }
        if (l < 0) return null
        return Step(
            "line-contradiction", listOf(b.focusLine(l)), emptyList(),
            "${b.lineLabel(l)} can't be completed as marked — one of its marks is wrong.", 0,
        )
    }

    private fun paints(deduced: List<Placement>) = deduced.any { it.value != ColorNonogramEngine.CROSSED }

    private fun lineComplete(b: HintBoard): Step? {
        val l = b.bestLine { line, deduced -> deduced.size == b.unknownCount(line) && paints(deduced) }
        if (l < 0) return null
        return b.lineStep(
            l, "line-complete", 1,
            "${b.lineLabel(l)} has only one arrangement that fits the cells marked so far — it can be finished.",
        )
    }

    private fun lineOverlap(b: HintBoard): Step? {
        val l = b.bestLine { _, deduced -> paints(deduced) }
        if (l < 0) return null
        return b.lineStep(
            l, "line-overlap", 2,
            "Look at ${b.lineLabel(l)}: every way its blocks fit the cells marked so far agrees on " +
                "${plural(b.deductions[l].size, "more cell")}. Blocks of different colors may touch.",
        )
    }

    private fun lineEmpties(b: HintBoard): Step? {
        val l = b.bestLine { _, _ -> true }
        if (l < 0) return null
        val n = b.deductions[l].size
        return b.lineStep(
            l, "line-empties", 3,
            if (n == b.unknownCount(l)) {
                "${b.lineLabel(l)} already has all its blocks — the rest of it can be crossed out."
            } else {
                "In ${b.lineLabel(l)}, ${plural(n, "cell")} can't be reached by any block — they can be crossed out."
            },
        )
    }

    /** What the row allows a cell and what the column allows it share a single value. */
    private fun crossingColors(b: HintBoard): Step? {
        fun list(mask: Int) = valuesIn(mask).joinToString(" or ") { b.valueLabel(it) }
        for (id in b.state.indices) {
            if (isSettled(b.state[id])) continue
            val byRow = b.solved[id / b.cols]?.masks?.get(id % b.cols) ?: continue
            val byCol = b.solved[b.rows + id % b.cols]?.masks?.get(id / b.cols) ?: continue
            val both = byRow and byCol
            if (both != 0 && !isSettled(both)) continue
            val reason = "At ${b.cellLabel(id)}, the row only allows ${list(byRow)} and the column only allows ${list(byCol)}"
            if (both == 0) {
                return Step(
                    "inconsistent-marks", b.cellLines(id), emptyList(),
                    "$reason. They have nothing in common, so a mark in that row or column is wrong.", 4,
                )
            }
            return Step(
                "crossing-colors", b.cellLines(id), listOf(Placement(id, toClient(valueOf(both)))),
                "$reason, so it must be ${b.valueLabel(valueOf(both))}.", 4,
            )
        }
        return null
    }

    /** Every value but one for a cell contradicts once its row and column are followed. */
    private fun twoLines(b: HintBoard): Step? {
        val inconsistent = Step(
            "inconsistent-marks", emptyList(), emptyList(),
            "Your marks can't all be right: the rows and columns run into a contradiction whatever " +
                "comes next. Undo back to a point you trust, or check your work.",
            5,
        )
        val state = b.state.copyOf()
        if (!b.propagate(state, (0 until b.rows + b.cols).toMutableList())) return inconsistent
        val open = b.state.indices.filter { !isSettled(b.state[it]) }
        var id = open.firstOrNull { isSettled(state[it]) } ?: -1
        var value = if (id < 0) -1 else valueOf(state[id])
        for (cell in open) {
            if (id >= 0) break
            val left = valuesIn(state[cell]).filter { v ->
                val t = state.copyOf()
                t[cell] = 1 shl v
                b.propagate(t, mutableListOf(cell / b.cols, b.rows + cell % b.cols))
            }
            if (left.isEmpty()) return inconsistent
            if (left.size == 1) {
                id = cell
                value = left[0]
            }
        }
        if (id < 0) return null
        return Step(
            "two-lines", b.cellLines(id), listOf(Placement(id, toClient(value))),
            "No single line settles a cell now. Look at ${b.cellLabel(id)}: suppose it is anything but " +
                "${b.valueLabel(value)}, and following its row and column leads to a contradiction, " +
                "so it must be ${b.valueLabel(value)}.",
            5,
        )
    }

    private fun plural(n: Int, word: String) = "$n $word${if (n == 1) "" else "s"}"

    /** Lines are rows, then columns; cell ids are row * cols + col. */
    private class HintBoard(val board: ColorNonogramEngine.Board, values: Map<String, Int>) {
        val rows = board.rows
        val cols = board.cols
        private val full = (1 shl (board.palette.size + 1)) - 1
        private val runs = board.rowClues + board.colClues
        private val lineCells: List<IntArray> =
            List(rows) { r -> IntArray(cols) { r * cols + it } } + List(cols) { c -> IntArray(rows) { it * cols + c } }
        val state = IntArray(rows * cols) { maskOfMark(values["${it % cols},${it / cols}"] ?: 0, full) }

        /** Per line, what it allows given the marks; null = they can't fit its clue. */
        val solved: List<LineResult?> = lineCells.mapIndexed { l, ids -> analyzeLine(IntArray(ids.size) { state[ids[it]] }, runs[l]) }

        /** Per line, the unmarked cells it settles on its own. */
        val deductions: List<List<Placement>> = lineCells.mapIndexed { l, ids ->
            val masks = solved[l]?.masks ?: return@mapIndexed emptyList()
            ids.indices.filter { !isSettled(state[ids[it]]) && isSettled(masks[it]) }
                .map { Placement(ids[it], toClient(valueOf(masks[it]))) }
        }

        fun unknownCount(l: Int) = lineCells[l].count { !isSettled(state[it]) }

        /** The line with the most deductions among those [accept] keeps, or -1. */
        fun bestLine(accept: (Int, List<Placement>) -> Boolean): Int =
            deductions.indices.filter { deductions[it].isNotEmpty() && accept(it, deductions[it]) }
                .maxByOrNull { deductions[it].size } ?: -1

        fun lineStep(l: Int, technique: String, depth: Int, explanation: String) =
            Step(technique, listOf(focusLine(l)), deductions[l], explanation, depth)

        fun focusLine(l: Int) = if (l < rows) Line(true, l) else Line(false, l - rows)

        fun cellLines(id: Int) = listOf(Line(true, id / cols), Line(false, id % cols))

        fun lineLabel(l: Int): String {
            val clue = runs[l].joinToString(", ") { "${it.count} ${board.palette.getOrNull(it.color - 1)}" }.ifEmpty { "none" }
            return "${if (l < rows) "Row ${l + 1}" else "Column ${l - rows + 1}"} (clue $clue)"
        }

        fun cellLabel(id: Int) = "row ${id / cols + 1}, column ${id % cols + 1}"

        fun valueLabel(value: Int) = if (value == 0) "empty" else board.palette[value - 1]

        /** Line-solve the queued lines to a fixed point, in place. False on contradiction. */
        fun propagate(state: IntArray, queue: MutableList<Int>): Boolean {
            val queued = BooleanArray(rows + cols)
            for (l in queue) queued[l] = true
            while (queue.isNotEmpty()) {
                val l = queue.removeAt(queue.lastIndex)
                queued[l] = false
                val ids = lineCells[l]
                val masks = analyzeLine(IntArray(ids.size) { state[ids[it]] }, runs[l])?.masks ?: return false
                for (i in ids.indices) {
                    val id = ids[i]
                    if (masks[i] == state[id]) continue
                    state[id] = masks[i]
                    val cross = if (l < rows) rows + id % cols else id / cols
                    if (!queued[cross]) {
                        queued[cross] = true
                        queue.add(cross)
                    }
                }
            }
            return true
        }
    }
}
