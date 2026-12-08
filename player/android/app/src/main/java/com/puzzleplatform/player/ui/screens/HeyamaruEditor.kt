package com.puzzleplatform.player.ui.screens

import androidx.compose.runtime.Composable
import com.puzzleplatform.player.puzzle.HeyamaruAuthoring
import com.puzzleplatform.player.puzzle.HeyawakeDraft

/**
 * Review body for a parsed Heyamaru. Its board is Heyawake's, so this is
 * [HeyawakeRoomEditor] (tap a cell to type its room's clue, toggle its walls, delete
 * its row or column; add a missed row or column at an edge) with Heyamaru's checks: a
 * clue may reach twice its room's cells, and a board with no clues is flagged.
 */
@Composable
fun HeyamaruEditor(
    draft: HeyawakeDraft,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    onChange: ((HeyawakeDraft) -> HeyawakeDraft) -> Unit,
) {
    HeyawakeRoomEditor(
        draft = draft,
        selectedCell = selectedCell,
        onSelectCell = onSelectCell,
        onChange = onChange,
        formatProblems = HeyamaruAuthoring::formatProblems,
        problems = HeyamaruAuthoring::problems,
        maxClue = { HeyamaruAuthoring.maxClue(it.cells.size) },
    )
}
