package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull

/**
 * The Number Skeleton (Nansuke) rules shared by play and authoring, a port of
 * frontend/src/components/numberSkeletonRules.ts. Pure, so it's unit-testable.
 *
 * Cells: 1 = a white cell, 0 = a black block. Slots are Skeleton Puzzle's
 * ([SkeletonRules.findSlots]: maximal across/down runs of 2+ white cells, across first in
 * reading order, then down). The player places whole numbers: userValues "p:<slot>" ->
 * number index + 1.
 */
object NumberSkeletonRules {
    /** The canon, also the authoring draft. */
    data class Board(
        val cells: List<List<Int>> = emptyList(),
        val numbers: List<String> = emptyList(),
    ) {
        val rows: Int get() = cells.size
        val cols: Int get() = cells.firstOrNull()?.size ?: 0
    }

    val DIGITS = Regex("^[0-9]+$")

    fun parse(canon: JsonObject): Board {
        val cells = (canon["cells"] as? JsonArray)?.map { row ->
            (row as? JsonArray)?.map { (it as? JsonPrimitive)?.intOrNull?.takeIf { v -> v == 1 } ?: 0 } ?: emptyList()
        } ?: emptyList()
        val cols = cells.maxOfOrNull { it.size } ?: 0
        val numbers = (canon["numbers"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull } ?: emptyList()
        return Board(cells.map { it + List(cols - it.size) { 0 } }, numbers)
    }

    fun toCanon(board: Board): JsonObject = JsonObject(mapOf(
        "cells" to JsonArray(board.cells.map { row -> JsonArray(row.map { JsonPrimitive(it) }) }),
        "numbers" to JsonArray(board.numbers.map { JsonPrimitive(it) }),
    ))

    fun findSlots(cells: List<List<Int>>): List<SkeletonRules.Slot> = SkeletonRules.findSlots(cells)

    /** The digit in each cell, "" where no placed number covers it (across wins a clash). */
    fun grid(board: Board, slots: List<SkeletonRules.Slot>, placed: Map<Int, Int>): List<List<String>> {
        val grid = board.cells.map { row -> MutableList(row.size) { "" } }
        for (slot in slots.reversed()) {
            val n = placed[slot.index] ?: continue
            val digits = board.numbers[n]
            slot.cells.forEachIndexed { i, (r, c) -> grid[r][c] = digits.getOrNull(i)?.toString() ?: "" }
        }
        return grid
    }

    /** Numbers that could go in [slot]: its length, unused elsewhere, agreeing with digits already there. */
    fun candidates(board: Board, slots: List<SkeletonRules.Slot>, placed: Map<Int, Int>, slot: SkeletonRules.Slot): List<Int> {
        val others = placed - slot.index
        val used = others.values.toSet()
        val grid = grid(board, slots, others)
        return board.numbers.indices.filter { i ->
            val n = board.numbers[i]
            i !in used && n.length == slot.length &&
                slot.cells.withIndex().all { (k, rc) -> grid[rc.first][rc.second].let { it == "" || it == n[k].toString() } }
        }
    }

    fun filledCells(board: Board, slots: List<SkeletonRules.Slot>, placed: Map<Int, Int>): Int =
        grid(board, slots, placed).sumOf { row -> row.count { it != "" } }

    /** Every number placed once, every slot filled, and crossing numbers agree. */
    fun isSolved(board: Board, slots: List<SkeletonRules.Slot>, placed: Map<Int, Int>): Boolean {
        if (slots.isEmpty() || placed.size != slots.size || board.numbers.size != slots.size) return false
        if (placed.values.toSet().size != placed.size) return false
        val seen = HashMap<Pair<Int, Int>, Char>()
        for (slot in slots) {
            val n = placed[slot.index] ?: return false
            val digits = board.numbers[n]
            if (digits.length != slot.length) return false
            for ((k, rc) in slot.cells.withIndex()) {
                val prev = seen.put(rc, digits[k])
                if (prev != null && prev != digits[k]) return false
            }
        }
        return true
    }

    /** Format problems: block create/save (the API's semanticChecks rejects the same). */
    fun formatProblems(board: Board): List<String> = buildList {
        if (board.rows == 0 || board.cols == 0) {
            add("No cells")
            return@buildList
        }
        val slotLengths = findSlots(board.cells).groupingBy { it.length }.eachCount()
        val lengths = board.numbers.groupingBy { it.length }.eachCount()
        board.numbers.forEachIndexed { i, n ->
            if (!DIGITS.matches(n)) add("Number ${i + 1} \"$n\" must be digits only")
            else if (n.length < 2) add("Number ${i + 1} \"$n\" is under 2 digits")
        }
        for (len in (slotLengths.keys + lengths.keys).toSortedSet()) {
            val s = slotLengths[len] ?: 0
            val w = lengths[len] ?: 0
            if (s != w) {
                add("$s slot${if (s == 1) "" else "s"} of length $len but $w number${if (w == 1) "" else "s"} of $len digit${if (len == 1) "" else "s"}")
            }
        }
    }

    /** Overridable misread warnings: white cells in no slot. */
    fun warnings(board: Board): List<String> {
        val covered = findSlots(board.cells).flatMap { it.cells }.toSet()
        return buildList {
            for (r in 0 until board.rows) for (c in 0 until board.cols) {
                if (board.cells[r][c] == 1 && (r to c) !in covered) add("R${r + 1}C${c + 1} is a white cell in no slot")
            }
        }
    }

    /** Parse the editor's number text: one number per line, spaces dropped, blank lines skipped. */
    fun parseNumberLines(text: String): List<String> =
        text.lines().map { it.replace(Regex("\\s+"), "") }.filter { it.isNotEmpty() }
}

/**
 * Number Skeleton / Nansuke (puzzle type 69). Ports
 * frontend/src/{extractors,progress}/numberSkeleton.ts and the completion check in
 * numberSkeletonRules.ts. The answer is `{ placements: [{ number, r, c, dir }] }`;
 * userValues are keyed "p:<slot>" -> number index + 1.
 */
object NumberSkeletonEngine : PuzzleEngine {
    override val puzzleType: Int = 69

    fun parse(puzzle: Puzzle): NumberSkeletonRules.Board = NumberSkeletonRules.parse(puzzle.canonRepr)

    override fun extractAnswer(puzzle: Puzzle, userValues: Map<String, Int>): JsonObject {
        val board = parse(puzzle)
        val slots = NumberSkeletonRules.findSlots(board.cells)
        val placed = SkeletonRules.placements(userValues, slots.size, board.numbers.size)
        val placements = slots.mapNotNull { s ->
            val n = placed[s.index] ?: return@mapNotNull null
            JsonObject(mapOf(
                "number" to JsonPrimitive(n),
                "r" to JsonPrimitive(s.r),
                "c" to JsonPrimitive(s.c),
                "dir" to JsonPrimitive(s.dir.json),
            ))
        }
        return JsonObject(mapOf("placements" to JsonArray(placements)))
    }

    override fun restoreUserValues(puzzle: Puzzle, answer: JsonObject): Map<String, Int> {
        val board = parse(puzzle)
        val slots = NumberSkeletonRules.findSlots(board.cells)
        val list = answer["placements"] as? JsonArray ?: return emptyMap()
        return buildMap {
            for (p in list) {
                val obj = p as? JsonObject ?: continue
                val n = (obj["number"] as? JsonPrimitive)?.intOrNull ?: continue
                val r = (obj["r"] as? JsonPrimitive)?.intOrNull ?: continue
                val c = (obj["c"] as? JsonPrimitive)?.intOrNull ?: continue
                val dir = (obj["dir"] as? JsonPrimitive)?.contentOrNull
                val slot = slots.firstOrNull { it.r == r && it.c == c && it.dir.json == dir } ?: continue
                if (n in board.numbers.indices) put(SkeletonRules.slotKey(slot.index), n + 1)
            }
        }
    }

    /** White cells holding a digit / all white cells * 100. */
    override fun computeProgress(puzzle: Puzzle, userValues: Map<String, Int>): Double {
        val board = parse(puzzle)
        val total = SkeletonRules.countCells(board.cells)
        if (total == 0) return 0.0
        val slots = NumberSkeletonRules.findSlots(board.cells)
        val placed = SkeletonRules.placements(userValues, slots.size, board.numbers.size)
        return (NumberSkeletonRules.filledCells(board, slots, placed).toDouble() / total * 100.0).coerceAtMost(100.0)
    }

    /** Every placed number is the stored solution's in that slot. */
    override fun matchesSolution(puzzle: Puzzle, userValues: Map<String, Int>): Boolean? {
        val board = parse(puzzle)
        return SolutionCheck.matches(userValues, SkeletonRules.expected(board.cells, board.numbers, puzzle.solutionRepr, "number"))
    }

    override fun isComplete(puzzle: Puzzle, userValues: Map<String, Int>): Boolean {
        val board = parse(puzzle)
        val slots = NumberSkeletonRules.findSlots(board.cells)
        return NumberSkeletonRules.isSolved(board, slots, SkeletonRules.placements(userValues, slots.size, board.numbers.size))
    }
}
