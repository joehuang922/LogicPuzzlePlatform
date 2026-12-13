package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.puzzleplatform.player.data.model.Puzzle

/**
 * Diagonal sudoku (type 63), the analog of frontend/src/components/DiagonalSudokuBoard.tsx:
 * the 9x9 sudoku board with both main diagonals drawn dotted and counted as units. Input,
 * notes, conflicts (rows, columns, boxes, diagonals) and the hint highlight are
 * [SudokuBoard]'s. The admin review edits givens on this same board.
 */
@Composable
fun DiagonalSudokuBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    liveValidate: Boolean,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    modifier: Modifier = Modifier,
    hintCell: String? = null,
) {
    SudokuBoard(
        puzzle = puzzle,
        userValues = userValues,
        liveValidate = liveValidate,
        selectedCell = selectedCell,
        onSelectCell = onSelectCell,
        modifier = modifier,
        hintCell = hintCell,
        diagonals = true,
    )
}
