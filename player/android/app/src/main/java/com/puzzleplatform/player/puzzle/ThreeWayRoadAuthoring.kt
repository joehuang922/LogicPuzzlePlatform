package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlin.math.roundToInt

/** A Three-way Road question being authored: the grid size, the ▽ cells and the circles. */
data class ThreeWayRoadDraft(
    val rows: Int = 0,
    val cols: Int = 0,
    val triangles: List<Pair<Int, Int>> = emptyList(),
    val circles: List<KuralinEngine.Circle> = emptyList(),
) {
    fun circleAt(dr: Int, dc: Int): KuralinEngine.Circle? = circles.firstOrNull { it.dr == dr && it.dc == dc }
}

/**
 * Pure helpers for authoring a Three-way Road question in the Admin screen, the analog of
 * frontend/src/components/ThreeWayRoadEditor.tsx. A tap snaps to the nearest half-cell
 * point ([nearestPoint]): a cell centre toggles its ▽, an edge midpoint or interior corner
 * cycles its circle none -> white -> gray -> black -> none (Tetro Chain K's order). Rows
 * and columns are added or removed at any edge; clues shift with the board.
 *
 * Kept free of Android/Compose types so it's unit-testable.
 */
object ThreeWayRoadAuthoring {

    const val PUZZLE_TYPE = 56

    /** Read a parser canon into a draft, keeping clues as they are (format problems list the bad ones). */
    fun draftFromCanon(canon: JsonObject): ThreeWayRoadDraft {
        val board = ThreeWayRoadEngine.parseBoard(canon)
        val triangles = (canon["triangles"] as? JsonArray)?.mapNotNull { el ->
            val pair = el as? JsonArray ?: return@mapNotNull null
            val r = (pair.getOrNull(0) as? JsonPrimitive)?.content?.toIntOrNull() ?: return@mapNotNull null
            val c = (pair.getOrNull(1) as? JsonPrimitive)?.content?.toIntOrNull() ?: return@mapNotNull null
            r to c
        } ?: emptyList()
        return ThreeWayRoadDraft(board.rows, board.cols, triangles, board.circles)
    }

    /** The canon `{ width, height, triangles, circles }` to POST. */
    fun canonFromDraft(draft: ThreeWayRoadDraft): JsonObject = JsonObject(
        mapOf(
            "width" to JsonPrimitive(draft.cols),
            "height" to JsonPrimitive(draft.rows),
            "triangles" to JsonArray(draft.triangles.map { (r, c) -> JsonArray(listOf(JsonPrimitive(r), JsonPrimitive(c))) }),
            "circles" to JsonArray(draft.circles.map { c ->
                JsonObject(
                    mapOf(
                        "dr" to JsonPrimitive(c.dr),
                        "dc" to JsonPrimitive(c.dc),
                        "color" to JsonPrimitive(c.color),
                    ),
                )
            }),
        ),
    )

    /** A throwaway puzzle carrying [draft] as its canon, for the review board (id keys its zoom). */
    fun previewPuzzle(draft: ThreeWayRoadDraft): Puzzle = Puzzle(
        id = "admin-three-way-road-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "three-way-road",
        puzzleTypeJpLabel = "サンサロード",
        difficulty = 1,
        width = draft.cols,
        height = draft.rows,
        canonRepr = canonFromDraft(draft),
    )

    /**
     * Snap a fractional tap (in cell units) to the nearest half-cell point inside the board,
     * as doubled (dr, dc): a cell centre (both odd), an edge midpoint or an interior corner.
     * Null off the board.
     */
    fun nearestPoint(fx: Float, fy: Float, rows: Int, cols: Int): Pair<Int, Int>? {
        val dr = (fy * 2).roundToInt()
        val dc = (fx * 2).roundToInt()
        if (dr < 1 || dc < 1 || dr > 2 * rows - 1 || dc > 2 * cols - 1) return null
        return dr to dc
    }

    /** A tap at doubled (dr, dc): a cell centre toggles its ▽, any other point cycles its circle. */
    fun tap(draft: ThreeWayRoadDraft, dr: Int, dc: Int): ThreeWayRoadDraft =
        if (dr % 2 == 1 && dc % 2 == 1) toggleTriangle(draft, (dr - 1) / 2, (dc - 1) / 2) else cycleCircle(draft, dr, dc)

    fun toggleTriangle(draft: ThreeWayRoadDraft, r: Int, c: Int): ThreeWayRoadDraft {
        if (r !in 0 until draft.rows || c !in 0 until draft.cols) return draft
        val has = (r to c) in draft.triangles
        val triangles = if (has) draft.triangles - (r to c) else draft.triangles + (r to c)
        return draft.copy(triangles = triangles.sortedWith(compareBy({ it.first }, { it.second })))
    }

    /** Cycle the circle at (dr, dc): none -> white -> gray -> black -> none. Invalid points are no-ops. */
    fun cycleCircle(draft: ThreeWayRoadDraft, dr: Int, dc: Int): ThreeWayRoadDraft {
        if (!KuralinEngine.isValidPoint(dr, dc, draft.rows, draft.cols)) return draft
        val rest = draft.circles.filterNot { it.dr == dr && it.dc == dc }
        val next = when (draft.circleAt(dr, dc)?.color) {
            null -> KuralinEngine.WHITE_CIRCLE
            KuralinEngine.WHITE_CIRCLE -> KuralinEngine.GRAY_CIRCLE
            KuralinEngine.GRAY_CIRCLE -> KuralinEngine.BLACK_CIRCLE
            else -> null
        }
        val circles = if (next == null) rest else rest + KuralinEngine.Circle(dr, dc, next)
        return draft.copy(circles = circles.sortedWith(compareBy({ it.dr }, { it.dc })))
    }

    /** Add an empty row at the top or bottom. */
    fun addRow(draft: ThreeWayRoadDraft, top: Boolean = false) =
        resized(draft, draft.rows + 1, draft.cols, edgeShift(top, add = true), 0)

    /** Add an empty column at the left or right. */
    fun addCol(draft: ThreeWayRoadDraft, left: Boolean = false) =
        resized(draft, draft.rows, draft.cols + 1, 0, edgeShift(left, add = true))

    /** Drop the top or bottom row and the clues that leave with it. Keeps at least two rows. */
    fun removeEdgeRow(draft: ThreeWayRoadDraft, top: Boolean) =
        if (draft.rows <= 2) draft else resized(draft, draft.rows - 1, draft.cols, edgeShift(top, add = false), 0)

    /** Drop the left or right column and the clues that leave with it. Keeps at least two columns. */
    fun removeEdgeCol(draft: ThreeWayRoadDraft, left: Boolean) =
        if (draft.cols <= 2) draft else resized(draft, draft.rows, draft.cols - 1, 0, edgeShift(left, add = false))

    /** Resize, moving every clue by ([dr], [dc]) cells. */
    private fun resized(draft: ThreeWayRoadDraft, rows: Int, cols: Int, dr: Int, dc: Int) = ThreeWayRoadDraft(
        rows,
        cols,
        draft.triangles.map { (r, c) -> r + dr to c + dc }.filter { (r, c) -> r in 0 until rows && c in 0 until cols },
        draft.circles.map { it.copy(dr = it.dr + 2 * dr, dc = it.dc + 2 * dc) }
            .filter { KuralinEngine.isValidPoint(it.dr, it.dc, rows, cols) },
    )

    data class Problem(val message: String, val r: Int, val c: Int)

    /** Port of threeWayRoadFormatProblems: the API rejects these, so they block saving. */
    fun formatProblemCells(draft: ThreeWayRoadDraft): List<Problem> = buildList {
        fun clamp(r: Int, c: Int) = r.coerceIn(0, maxOf(0, draft.rows - 1)) to c.coerceIn(0, maxOf(0, draft.cols - 1))
        val cells = HashSet<Pair<Int, Int>>()
        for ((r, c) in draft.triangles) {
            val (pr, pc) = clamp(r, c)
            if (r < 0 || c < 0 || r >= draft.rows || c >= draft.cols) {
                add(Problem("Triangle at R${r + 1}C${c + 1} is outside the grid", pr, pc))
            }
            if (!cells.add(r to c)) add(Problem("Two triangles at R${r + 1}C${c + 1}", pr, pc))
        }
        val seen = HashSet<Pair<Int, Int>>()
        for (k in draft.circles) {
            val (r, c) = clamp(Math.floorDiv(k.dr - 1, 2), Math.floorDiv(k.dc - 1, 2))
            if (k.dr < 1 || k.dc < 1 || k.dr > 2 * draft.rows - 1 || k.dc > 2 * draft.cols - 1) {
                add(Problem("Circle at (${k.dr},${k.dc}) is outside the grid", r, c))
            } else if (k.dr % 2 == 1 && k.dc % 2 == 1) {
                add(Problem("Circle at (${k.dr},${k.dc}) is at a cell centre", r, c))
            }
            if (!seen.add(k.dr to k.dc)) add(Problem("Two circles at (${k.dr},${k.dc})", r, c))
        }
    }

    fun formatProblems(draft: ThreeWayRoadDraft): List<String> = formatProblemCells(draft).map { it.message }

    /** Port of threeWayRoadWarnings: misread warnings, overridable. */
    fun warnings(draft: ThreeWayRoadDraft): List<String> = buildList {
        if (draft.triangles.isEmpty() && draft.circles.isEmpty()) add("No clues")
        for ((r, c) in draft.triangles) {
            if ((r == 0 || r == draft.rows - 1) && (c == 0 || c == draft.cols - 1)) {
                add("Triangle at R${r + 1}C${c + 1} is in a corner (it can never have 3 white neighbours)")
            }
        }
    }

    /** Everything that turns a batch tile red: the format problems, then misread warnings. */
    fun problems(draft: ThreeWayRoadDraft): List<String> {
        if (draft.rows < 2 || draft.cols < 2) return listOf("No grid")
        val format = formatProblems(draft)
        if (format.isNotEmpty()) return format
        return warnings(draft)
    }
}
