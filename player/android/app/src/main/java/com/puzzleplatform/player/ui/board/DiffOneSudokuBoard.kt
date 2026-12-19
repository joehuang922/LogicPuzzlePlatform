package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.DiffOneSudokuAuthoring
import com.puzzleplatform.player.puzzle.DiffOneSudokuEngine
import com.puzzleplatform.player.puzzle.UnequalSudokuEngine.Gap

/**
 * Diff-1 sudoku (type 67), the analog of frontend/src/components/DiffOneSudokuBoard.tsx:
 * the 9x9 sudoku board with the canon's double lines drawn on the cell edges. Input,
 * notes, conflicts (rows, columns, boxes, broken pairs) and the hint highlight are
 * [SudokuBoard]'s.
 *
 * Review (admin): with [onTapLine], a tap within a quarter cell of an interior edge
 * toggles that edge's double line ([DiffOneSudokuAuthoring.edgeAt]); any other tap
 * selects (or deselects) its cell, as in play.
 */
@Composable
fun DiffOneSudokuBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    liveValidate: Boolean,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    modifier: Modifier = Modifier,
    hintCell: String? = null,
    onTapLine: ((Gap) -> Unit)? = null,
) {
    val lines = remember(puzzle.id, puzzle.canonRepr) { DiffOneSudokuEngine.parseLines(puzzle) }
    SudokuBoard(
        puzzle = puzzle,
        userValues = userValues,
        liveValidate = liveValidate,
        selectedCell = selectedCell,
        onSelectCell = onSelectCell,
        modifier = modifier,
        hintCell = hintCell,
        lines = lines,
        onTapEdge = onTapLine?.let { tapLine ->
            { col: Float, row: Float ->
                val gap = DiffOneSudokuAuthoring.edgeAt(col, row)
                if (gap != null) {
                    tapLine(gap)
                } else if (col >= 0 && row >= 0 && col < DiffOneSudokuEngine.SIZE && row < DiffOneSudokuEngine.SIZE) {
                    val key = "${col.toInt()},${row.toInt()}"
                    onSelectCell(if (selectedCell == key) null else key)
                }
            }
        },
    )
}
