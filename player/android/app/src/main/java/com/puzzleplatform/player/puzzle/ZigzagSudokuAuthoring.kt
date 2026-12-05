package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.ZigzagSudokuEngine.SIZE
import com.puzzleplatform.player.puzzle.ZigzagSudokuEngine.Walls
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * A zigzag sudoku being reviewed in the Admin screen: the givens as "col,row" -> digit
 * (the map the player board renders, so every cell stays editable on an all-zero
 * preview canon) and the room walls, h 8x9 and v 9x8 (1 = wall).
 */
data class ZigzagSudokuDraft(
    val givens: Map<String, Int> = emptyMap(),
    val walls: Walls = Walls.boxes(),
)

/**
 * Pure mapping and checks for authoring zigzag sudoku (type 52), the Android analog of
 * the web ZigzagSudokuEditor. The board is always 9x9. Walls toggle freely; a layout
 * that isn't nine rooms of nine cells, or a wall with the same room on both sides, is a
 * format problem (the API rejects it too). Repeated givens are an overridable warning.
 */
object ZigzagSudokuAuthoring {
    const val PUZZLE_TYPE = 52

    fun draftFromCanon(canon: JsonObject): ZigzagSudokuDraft {
        val hints = UnequalSudokuEngine.parseGrid(canon["hints"], SIZE, SIZE)
        val givens = buildMap {
            for (r in 0 until SIZE) for (c in 0 until SIZE) {
                if (hints[r][c] in 1..9) put("$c,$r", hints[r][c])
            }
        }
        return ZigzagSudokuDraft(givens = givens, walls = ZigzagSudokuEngine.parseWalls(canon))
    }

    fun canonFromDraft(draft: ZigzagSudokuDraft): JsonObject = JsonObject(
        mapOf(
            "hints" to grid(List(SIZE) { r -> List(SIZE) { c -> draft.givens["$c,$r"]?.takeIf { it in 1..9 } ?: 0 } }),
            "edges" to JsonObject(mapOf("h" to grid(draft.walls.h), "v" to grid(draft.walls.v))),
        ),
    )

    /** The board to review on: the draft's walls with all-zero hints, so no cell is locked. */
    fun previewPuzzle(draft: ZigzagSudokuDraft): Puzzle = Puzzle(
        id = "admin-zigzag-sudoku-draft",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "zigzag-sudoku",
        puzzleTypeJpLabel = "ジグザグ数独",
        difficulty = 1,
        width = SIZE,
        height = SIZE,
        canonRepr = canonFromDraft(draft.copy(givens = emptyMap())),
    )

    /** Set (1-9) or clear (null) the given at "col,row". */
    fun setGiven(draft: ZigzagSudokuDraft, cell: String, digit: Int?): ZigzagSudokuDraft =
        draft.copy(givens = if (digit != null && digit in 1..9) draft.givens + (cell to digit) else draft.givens - cell)

    /** Toggle the wall under (row, col) ([horizontal]) or right of it. Off-board edges are ignored. */
    fun toggleWall(draft: ZigzagSudokuDraft, horizontal: Boolean, row: Int, col: Int): ZigzagSudokuDraft {
        fun flipped(rows: List<List<Int>>) = rows.mapIndexed { r, line ->
            if (r != row) line else line.mapIndexed { c, v -> if (c == col) 1 - v else v }
        }
        val w = draft.walls
        return if (horizontal) {
            if (row !in 0 until SIZE - 1 || col !in 0 until SIZE) draft else draft.copy(walls = w.copy(h = flipped(w.h)))
        } else {
            if (row !in 0 until SIZE || col !in 0 until SIZE - 1) draft else draft.copy(walls = w.copy(v = flipped(w.v)))
        }
    }

    /**
     * The inner edge nearest a tap at fractional cell coords, as (horizontal, row, col)
     * for [toggleWall]; null on the outer border.
     */
    fun edgeAt(fc: Float, fr: Float): Triple<Boolean, Int, Int>? {
        val col = fc.toInt().coerceIn(0, SIZE - 1)
        val row = fr.toInt().coerceIn(0, SIZE - 1)
        val dx = fc - col
        val dy = fr - row
        val options = buildList {
            if (col > 0) add(dx to Triple(false, row, col - 1))
            if (col < SIZE - 1) add((1 - dx) to Triple(false, row, col))
            if (row > 0) add(dy to Triple(true, row - 1, col))
            if (row < SIZE - 1) add((1 - dy) to Triple(true, row, col))
        }
        return options.minByOrNull { it.first }?.second
    }

    /** Cells ("col,row") on either side of a wall that doesn't close off a room. */
    fun danglingWallCells(walls: Walls): Set<String> {
        val room = ZigzagSudokuEngine.rooms(walls)
        return buildSet {
            for (r in 0 until SIZE) for (c in 0 until SIZE) {
                if (r < SIZE - 1 && walls.hAt(r, c) && room[r][c] == room[r + 1][c]) { add("$c,$r"); add("$c,${r + 1}") }
                if (c < SIZE - 1 && walls.vAt(r, c) && room[r][c] == room[r][c + 1]) { add("$c,$r"); add("${c + 1},$r") }
            }
        }
    }

    /** Cells ("col,row") of rooms that don't have nine cells. */
    fun wrongSizeRoomCells(walls: Walls): Set<String> {
        val room = ZigzagSudokuEngine.rooms(walls)
        val sizes = room.flatMap { it.asList() }.groupingBy { it }.eachCount()
        return buildSet {
            for (r in 0 until SIZE) for (c in 0 until SIZE) if (sizes[room[r][c]] != SIZE) add("$c,$r")
        }
    }

    /**
     * Problems that block creating the question: port of the web
     * zigzagSudokuFormatProblems (and the API's semanticChecks[52]).
     */
    fun formatProblems(draft: ZigzagSudokuDraft): List<String> {
        val walls = draft.walls
        val room = ZigzagSudokuEngine.rooms(walls)
        val sizes = room.flatMap { it.asList() }.groupingBy { it }.eachCount()
        return buildList {
            if (danglingWallCells(walls).isNotEmpty()) {
                add("A wall doesn't close off a room (same room on both sides).")
            }
            if (sizes.size != SIZE || sizes.values.any { it != SIZE }) {
                add(
                    "The walls must make 9 rooms of 9 cells (now ${sizes.size} rooms: " +
                        "${sizes.toSortedMap().values.joinToString(", ")}).",
                )
            }
        }
    }

    /** Format problems plus overridable misread warnings: the list that turns a batch tile red. */
    fun problems(draft: ZigzagSudokuDraft): List<String> {
        val repeats = ZigzagSudokuEngine.conflicts(
            ZigzagSudokuEngine.grid(Array(SIZE) { IntArray(SIZE) }, draft.givens),
            ZigzagSudokuEngine.rooms(draft.walls),
        )
        return buildList {
            addAll(formatProblems(draft))
            if (repeats.isNotEmpty()) add("${repeats.size} givens repeat a digit in a row, column or room (red on the board).")
            if (draft.givens.isEmpty()) add("No givens.")
        }
    }

    private fun grid(rows: List<List<Int>>): JsonArray =
        JsonArray(rows.map { row -> JsonArray(row.map { JsonPrimitive(it) }) })
}
