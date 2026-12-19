import { CellValues } from "../../types";
import { sudokuGeometry } from "../sudoku/board";
import { sudokuDims } from "../sudoku/dims";
import { Geometry, UnitBoard } from "../sudoku/units";
import { buildJointBoard, withJointGrids } from "../joint-sudoku/board";

/**
 * Canonical diff-1 sudoku (schemas/canon/diff-1-sudoku.json, 一差ナンプレ): the standard
 * 9x9 sudoku with 3x3 boxes and double lines between neighbours. right[r][c] = 1 marks
 * (r,c) | (r,c+1), down[r][c] = 1 marks (r,c) | (r+1,c). Cells across a double line
 * differ by exactly 1; every other neighbouring pair differs by 2 or more. Joint
 * sudoku's rule on the boxed board.
 */
export interface DiffOneSudokuCanon {
  hints: number[][];
  right: number[][];
  down: number[][];
}

/** Rows, columns and 3x3 boxes, with every neighbour pair: joined, or apart. */
export function diffOneGeometry(canon: DiffOneSudokuCanon): Geometry {
  return withJointGrids(sudokuGeometry(sudokuDims({})), canon);
}

/** Givens win; otherwise the player's entry keyed "col,row". Pencil marks are ignored. */
export function buildDiffOneBoard(canon: DiffOneSudokuCanon, entered: CellValues): UnitBoard {
  return buildJointBoard(canon, entered, diffOneGeometry(canon));
}
