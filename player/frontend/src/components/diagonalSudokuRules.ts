import { DiagonalSudokuCanon } from "../types/canon";
import { SudokuSize, conflictCells } from "./sudokuRules";

/**
 * Diagonal sudoku (type 63): a 9x9 with 3x3 boxes whose two main diagonals are units
 * too. The canon is just the givens, so there are no format problems beyond its shape.
 */
export const DIAGONAL_DIMS: SudokuSize = { roomWidth: 3, roomHeight: 3, size: 9, diagonals: true };

/** Is (row, col) on a main diagonal of the 9x9? */
export function onDiagonal(row: number, col: number): boolean {
  return row === col || row + col === 8;
}

/** Givens that repeat a digit in a row, column, box or diagonal: a likely misread. */
export function diagonalRepeatedGivens(canon: DiagonalSudokuCanon): Set<string> {
  return conflictCells(DIAGONAL_DIMS, canon.hints);
}
