package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.FramedSudokuEngine

/**
 * Framed sudoku (type 65), the analog of frontend/src/components/FramedSudokuBoard.tsx:
 * the sudoku board with the canon's sum cages drawn on it. Input, notes, conflicts (rows,
 * columns, boxes, broken cages) and the hint highlight are [SudokuBoard]'s.
 *
 * Review (admin): [frames] overrides the canon's (the draft's walls and sums), and
 * [onTapEdge] takes taps instead of cell selection (Cages mode).
 */
@Composable
fun FramedSudokuBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    liveValidate: Boolean,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    modifier: Modifier = Modifier,
    hintCell: String? = null,
    frames: FramedSudokuEngine.Frames? = null,
    onTapEdge: ((col: Float, row: Float) -> Unit)? = null,
) {
    val canonFrames = remember(puzzle.id, puzzle.canonRepr) { FramedSudokuEngine.frames(puzzle.canonRepr) }
    SudokuBoard(
        puzzle = puzzle,
        userValues = userValues,
        liveValidate = liveValidate,
        selectedCell = selectedCell,
        onSelectCell = onSelectCell,
        modifier = modifier,
        hintCell = hintCell,
        frames = frames ?: canonFrames,
        onTapEdge = onTapEdge,
    )
}
