package com.puzzleplatform.player.puzzle

/**
 * Block Kakuro (puzzle type 62): a kakuro whose canon adds thick-outlined blocks
 * (`blocks: [{ top, left, rows, cols, sum }]`). [KakuroEngine] reads, checks and
 * completes the blocks along with the runs, so this only answers to type 62; the
 * answer (`values`), progress and `userValues` keys are kakuro's.
 */
object BlockKakuroEngine : PuzzleEngine by KakuroEngine {
    override val puzzleType: Int = 62
}
