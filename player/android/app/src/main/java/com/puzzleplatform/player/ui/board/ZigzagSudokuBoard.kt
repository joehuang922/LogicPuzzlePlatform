package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.ZigzagSudokuEngine

/**
 * Zigzag sudoku (type 52), the analog of frontend/src/components/ZigzagSudokuBoard.tsx:
 * the sudoku board with the canon's irregular rooms in place of the 3x3 boxes. Input,
 * notes, conflicts (rows, columns, rooms) and the hint highlight are [SudokuBoard]'s.
 *
 * Review (admin): [walls] overrides the canon's (the draft's walls, drawn as stored) and
 * [onTapEdge] turns taps into wall toggles (Walls mode).
 */
@Composable
fun ZigzagSudokuBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    liveValidate: Boolean,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    modifier: Modifier = Modifier,
    hintCell: String? = null,
    walls: ZigzagSudokuEngine.Walls? = null,
    onTapEdge: ((col: Float, row: Float) -> Unit)? = null,
) {
    val canonWalls = remember(puzzle.id, puzzle.canonRepr) { ZigzagSudokuEngine.parseWalls(puzzle) }
    SudokuBoard(
        puzzle = puzzle,
        userValues = userValues,
        liveValidate = liveValidate,
        selectedCell = selectedCell,
        onSelectCell = onSelectCell,
        modifier = modifier,
        hintCell = hintCell,
        walls = walls ?: canonWalls,
        onTapEdge = onTapEdge,
    )
}
