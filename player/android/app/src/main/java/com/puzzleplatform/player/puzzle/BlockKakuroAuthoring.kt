package com.puzzleplatform.player.puzzle

import com.puzzleplatform.player.data.model.Puzzle
import kotlinx.serialization.json.JsonObject

/**
 * Pure helpers for authoring a Block Kakuro (type 62) question, the analog of the web
 * KakuroEditor's Blocks mode. The cells are a kakuro's ([KakuroAuthoring]); a
 * [KakuroDraft]'s blocks are drawn as rectangles (sum unset until typed), renumbered,
 * or deleted. A layout that can't be a block (off the grid, over a clue cell, over 9
 * cells, an impossible or missing sum, two blocks ending in one cell) is allowed
 * mid-edit and listed by [formatProblems], which blocks saving, as the API's
 * semanticChecks does.
 */
object BlockKakuroAuthoring {

    const val PUZZLE_TYPE = 62

    fun draftFromCanon(canon: JsonObject): KakuroDraft =
        KakuroAuthoring.draftFromCanon(canon).copy(blocks = BlockKakuroRules.parseBlocks(canon["blocks"]))

    /** The canon `{ cells, blocks }` to POST. */
    fun canonFromDraft(draft: KakuroDraft): JsonObject =
        JsonObject(KakuroAuthoring.canonFromDraft(draft) + ("blocks" to BlockKakuroRules.toJson(draft.blocks)))

    /** A throwaway type-62 puzzle carrying [draft], for the review board (see [KakuroAuthoring.previewPuzzle]). */
    fun previewPuzzle(draft: KakuroDraft): Puzzle = KakuroAuthoring.previewPuzzle(draft).copy(
        id = "admin-block-kakuro-draft-${draft.rows}x${draft.cols}",
        puzzleType = PUZZLE_TYPE,
        puzzleTypeName = "block-kakuro",
        puzzleTypeJpLabel = "ブロック足し算クロス",
        canonRepr = canonFromDraft(draft),
    )

    /** Add the block spanning the two corner cells (either order), sum unset. Its index is the last. */
    fun addBlock(draft: KakuroDraft, col1: Int, row1: Int, col2: Int, row2: Int): KakuroDraft =
        draft.copy(blocks = draft.blocks + rectangle(col1, row1, col2, row2))

    /** The block spanning two corner cells, as a drag shows it before it's added. */
    fun rectangle(col1: Int, row1: Int, col2: Int, row2: Int): BlockKakuroRules.Block =
        BlockKakuroRules.Block(
            top = minOf(row1, row2),
            left = minOf(col1, col2),
            rows = kotlin.math.abs(row2 - row1) + 1,
            cols = kotlin.math.abs(col2 - col1) + 1,
            sum = null,
        )

    /** The block whose sum cell (bottom-right) is (col, row), the newest if several; else null. */
    fun blockAt(draft: KakuroDraft, col: Int, row: Int): Int? =
        draft.blocks.indexOfLast { it.right == col && it.bottom == row }.takeIf { it >= 0 }

    fun setSum(draft: KakuroDraft, index: Int, sum: Int?): KakuroDraft =
        draft.copy(blocks = draft.blocks.mapIndexed { i, b -> if (i == index) b.copy(sum = sum) else b })

    fun deleteBlock(draft: KakuroDraft, index: Int): KakuroDraft =
        draft.copy(blocks = draft.blocks.filterIndexed { i, _ -> i != index })

    /** The block problems that block saving, each with the block to mark. */
    fun blockProblems(draft: KakuroDraft): List<BlockKakuroRules.Problem> =
        BlockKakuroRules.formatProblems(draft.cells, draft.blocks)

    fun formatProblems(draft: KakuroDraft): List<String> = blockProblems(draft).map { it.text }

    /** Everything wrong: the kakuro misreads, the block format problems, and a board with no blocks. */
    fun problems(draft: KakuroDraft): List<String> = buildList {
        addAll(KakuroAuthoring.problems(draft))
        addAll(formatProblems(draft))
        if (draft.rows > 0 && draft.blocks.isEmpty()) add("No blocks")
    }
}
