package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonObject

/**
 * Pure helpers for authoring a Heyamaru question in the Admin screen, the analog of
 * frontend/src/components/HeyamaruEditor.tsx (the Heyawake room editor with
 * `variant="heyamaru"`). The board is Heyawake's, so the draft is a [HeyawakeDraft] and
 * every edit (clues, walls, rows, columns) is [HeyawakeAuthoring]'s. What differs is the
 * clue: a room's circle total (○ 1, ◎ 2), so it may reach twice the room's cells.
 *
 * [formatProblems] are Heyawake's plus a clue over twice its room, which the API rejects
 * too; [problems] adds the overridable "No clues".
 */
object HeyamaruAuthoring {

    const val PUZZLE_TYPE = 55

    fun draftFromCanon(canon: JsonObject): HeyawakeDraft = HeyawakeAuthoring.draftFromCanon(canon)

    fun canonFromDraft(draft: HeyawakeDraft): JsonObject = HeyawakeAuthoring.canonFromDraft(draft)

    /** A throwaway puzzle for previewing [draft] on the player board, keyed on its size. */
    fun previewPuzzle(draft: HeyawakeDraft): Puzzle = Puzzle(
        id = "admin-heyamaru-${draft.height}x${draft.width}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "heyamaru",
        puzzleTypeJpLabel = "へやまる",
        difficulty = 1,
        width = draft.width,
        height = draft.height,
        canonRepr = canonFromDraft(draft),
    )

    /** Largest clue a room of [cells] cells may carry: every cell a ◎. */
    fun maxClue(cells: Int): Int = 2 * cells

    fun setClue(draft: HeyawakeDraft, col: Int, row: Int, clue: Int?): HeyawakeDraft =
        HeyawakeAuthoring.setClue(draft, col, row, clue)

    fun toggleWall(draft: HeyawakeDraft, col: Int, row: Int, side: WallSide): HeyawakeDraft =
        HeyawakeAuthoring.toggleWall(draft, col, row, side)

    fun addRow(draft: HeyawakeDraft, top: Boolean = false): HeyawakeDraft = HeyawakeAuthoring.addRow(draft, top)

    fun addCol(draft: HeyawakeDraft, left: Boolean = false): HeyawakeDraft = HeyawakeAuthoring.addCol(draft, left)

    fun removeRow(draft: HeyawakeDraft, row: Int): HeyawakeDraft = HeyawakeAuthoring.removeRow(draft, row)

    fun removeCol(draft: HeyawakeDraft, col: Int): HeyawakeDraft = HeyawakeAuthoring.removeCol(draft, col)

    /** Heyawake's format problems, plus a clue over twice its room's cells. Creating is refused while any remain. */
    fun formatProblems(draft: HeyawakeDraft): List<String> {
        val base = HeyawakeAuthoring.formatProblems(draft)
        if (draft.width <= 0 || draft.height <= 0) return base
        return base + draft.regions().mapNotNull { room ->
            val clue = room.clue ?: return@mapNotNull null
            if (clue > maxClue(room.cells.size)) "Room at ${room.label} has clue $clue, more than twice its ${room.cells.size} cells" else null
        }
    }

    /** Every issue: the [formatProblems], then "No clues" (overridable). Empty when clean. */
    fun problems(draft: HeyawakeDraft): List<String> =
        formatProblems(draft) + if (draft.width > 0 && draft.height > 0 && draft.clues.isEmpty()) listOf("No clues") else emptyList()
}
