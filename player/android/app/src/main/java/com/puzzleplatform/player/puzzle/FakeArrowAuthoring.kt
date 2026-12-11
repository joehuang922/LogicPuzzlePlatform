package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.CountryRoadEngine.Board
import kotlinx.serialization.json.JsonObject

/**
 * Pure helpers for authoring a Fake Arrow question in the Admin screen, the analog of
 * frontend/src/components/FakeArrowEditor.tsx. The board is Country Road's walls format with
 * arrow codes in the cells (0 none, 1 up, 2 right, 3 down, 4 left), so the draft is a
 * [CountryRoadEngine.Board] and walls and rows / columns edit through [CountryRoadAuthoring].
 * A tap in Arrows mode cycles a cell none -> up -> right -> down -> left -> none.
 * [formatProblemCells] ports fakeArrowFormatProblems (and the API) and blocks saving;
 * [warningCells] ports fakeArrowWarnings.
 *
 * Kept free of Android/Compose types so it's unit-testable.
 */
object FakeArrowAuthoring {

    const val PUZZLE_TYPE = 61

    /** The canon's board with every grid made exactly the cells' size and arrows in 0..4. */
    fun draftFromCanon(canon: JsonObject): Board {
        val b = CountryRoadAuthoring.draftFromCanon(canon)
        return b.copy(cells = b.cells.map { row -> row.map { if (it in 1..4) it else 0 } })
    }

    fun canonFromDraft(draft: Board): JsonObject = CountryRoadAuthoring.canonFromDraft(draft)

    /** A throwaway puzzle carrying [draft] as its canon, for the review board (id keys its zoom). */
    fun previewPuzzle(draft: Board): Puzzle = Puzzle(
        id = "admin-fake-arrow-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "fake-arrow",
        puzzleTypeJpLabel = "フェイクアロー",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    /** Cycle the cell's arrow: none -> up -> right -> down -> left -> none ([back] reverses). */
    fun cycleArrow(draft: Board, r: Int, c: Int, back: Boolean = false): Board {
        if (r !in 0 until draft.rows || c !in 0 until draft.cols) return draft
        return draft.copy(cells = draft.cells.mapIndexed { i, row ->
            if (i != r) row else row.mapIndexed { j, v -> if (j == c) (v + if (back) 4 else 1).mod(5) else v }
        })
    }

    fun toggleWall(draft: Board, key: String) = CountryRoadAuthoring.toggleWall(draft, key)

    fun addRow(draft: Board, top: Boolean = false) = CountryRoadAuthoring.addRow(draft, top)

    fun addCol(draft: Board, left: Boolean = false) = CountryRoadAuthoring.addCol(draft, left)

    fun removeEdgeRow(draft: Board, top: Boolean) = CountryRoadAuthoring.removeEdgeRow(draft, top)

    fun removeEdgeCol(draft: Board, left: Boolean) = CountryRoadAuthoring.removeEdgeCol(draft, left)

    /** Port of fakeArrowFormatProblems: the API rejects these, so they block saving. */
    fun formatProblemCells(draft: Board): List<CountryRoadAuthoring.Problem> = buildList {
        val rows = draft.rows
        val cols = draft.cols
        if (rows == 0 || cols == 0 || draft.cells.any { it.size != cols }) {
            add(CountryRoadAuthoring.Problem("Rows of cells differ in length", 0, 0))
            return@buildList
        }
        val fits = { g: List<List<Int>>, hh: Int, ww: Int -> g.size == hh && g.all { it.size == ww } }
        if (!fits(draft.h, rows - 1, cols) || !fits(draft.v, rows, cols - 1)) {
            add(CountryRoadAuthoring.Problem("Walls don't match the ${cols}x$rows grid", 0, 0))
            return@buildList
        }
        if (rows < 2 || cols < 2) {
            add(CountryRoadAuthoring.Problem("The board must be at least 2x2", 0, 0))
            return@buildList
        }
        val (ids, count) = CountryRoadEngine.rooms(draft)
        for (r in 0 until rows) for (c in 0 until cols) {
            val inside = (r < rows - 1 && draft.wallBelow(r, c) && ids[r][c] == ids[r + 1][c]) ||
                (c < cols - 1 && draft.wallRight(r, c) && ids[r][c] == ids[r][c + 1])
            if (inside) add(CountryRoadAuthoring.Problem("Wall at R${r + 1}C${c + 1} doesn't close off a room", r, c))
        }
        val armed = BooleanArray(count)
        for (r in 0 until rows) for (c in 0 until cols) if (draft.number(r, c) in 1..4) armed[ids[r][c]] = true
        val reported = HashSet<Int>()
        for (r in 0 until rows) for (c in 0 until cols) {
            val id = ids[r][c]
            if (armed[id] || !reported.add(id)) continue
            add(CountryRoadAuthoring.Problem("The room at R${r + 1}C${c + 1} has no arrow", r, c))
        }
    }

    fun formatProblems(draft: Board): List<String> = formatProblemCells(draft).map { it.message }

    /** Port of fakeArrowWarnings: misreads an admin may override. */
    fun warningCells(draft: Board): List<CountryRoadAuthoring.Problem> =
        if (CountryRoadEngine.rooms(draft).second <= 1) listOf(CountryRoadAuthoring.Problem("Only one room", 0, 0)) else emptyList()

    /** Cells of every room without an arrow, tinted on the review board. */
    fun unarmedCells(draft: Board): Set<Pair<Int, Int>> {
        val (ids, count) = CountryRoadEngine.rooms(draft)
        val armed = BooleanArray(count)
        for (r in 0 until draft.rows) for (c in 0 until draft.cols) if (draft.number(r, c) in 1..4) armed[ids[r][c]] = true
        return buildSet { for (r in 0 until draft.rows) for (c in 0 until draft.cols) if (!armed[ids[r][c]]) add(r to c) }
    }

    /** Everything that turns a batch tile red: the format problems, then misread warnings. */
    fun problems(draft: Board): List<String> {
        if (draft.rows < 2 || draft.cols < 2) return listOf("No grid")
        val format = formatProblems(draft)
        return if (format.isNotEmpty()) format else warningCells(draft).map { it.message }
    }
}
