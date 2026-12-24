package com.puzzleplatform.player.ui.board

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import com.puzzleplatform.player.data.model.Puzzle
import com.puzzleplatform.player.puzzle.ArrowSudokuEngine

/**
 * Arrow sudoku (type 72), the analog of frontend/src/components/ArrowSudokuBoard.tsx: the
 * sudoku board with the canon's arrows drawn on it. Input, notes, conflicts (rows, columns,
 * boxes, broken arrows) and the hint highlight are [SudokuBoard]'s.
 *
 * Review (admin): [arrowInput] draws and deletes arrows instead of selecting cells, and
 * [problemCells] ("col,row") marks the cells of format problems.
 */
@Composable
fun ArrowSudokuBoard(
    puzzle: Puzzle,
    userValues: Map<String, Int>,
    liveValidate: Boolean,
    selectedCell: String?,
    onSelectCell: (String?) -> Unit,
    modifier: Modifier = Modifier,
    hintCell: String? = null,
    arrowInput: ArrowInput? = null,
    problemCells: Set<String> = emptySet(),
) {
    val arrows = remember(puzzle.id, puzzle.canonRepr) { ArrowSudokuEngine.parseArrows(puzzle.canonRepr) }
    SudokuBoard(
        puzzle = puzzle,
        userValues = userValues,
        liveValidate = liveValidate,
        selectedCell = selectedCell,
        onSelectCell = onSelectCell,
        modifier = modifier,
        hintCell = hintCell,
        arrows = arrows,
        arrowInput = arrowInput,
        problemCells = problemCells,
    )
}

/**
 * The review's Arrows mode: a drag in fractional cell coords ([onStart], [onMove],
 * [onEnd]) with the arrow drawn so far in [drawing], and a tap on a cell ([onTap]).
 */
class ArrowInput(
    val drawing: List<Pair<Int, Int>>,
    val onTap: (col: Int, row: Int) -> Unit,
    val onStart: (col: Float, row: Float) -> Unit,
    val onMove: (col: Float, row: Float) -> Unit,
    val onEnd: () -> Unit,
)
