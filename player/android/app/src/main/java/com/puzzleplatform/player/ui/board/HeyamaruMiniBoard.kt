package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.puzzleplatform.player.puzzle.HeyawakeDraft

/**
 * A tiny, non-interactive Heyamaru preview for an Admin batch tile. Its draft is a
 * Heyawake room layout (walls and clues), so it draws as [HeyawakeMiniBoard], framed in
 * red when [hasProblems].
 */
@Composable
fun HeyamaruMiniBoard(
    draft: HeyawakeDraft,
    hasProblems: Boolean,
    modifier: Modifier = Modifier,
    size: Dp = 104.dp,
) {
    HeyawakeMiniBoard(draft = draft, hasProblems = hasProblems, modifier = modifier, size = size)
}
