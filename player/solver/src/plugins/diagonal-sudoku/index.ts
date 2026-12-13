import { SolverPlugin } from "../../types";
import { UnitBoard } from "../sudoku/units";
import { UnitModel } from "../sudoku/unitModel";
import { SUDOKU_TECHNIQUES } from "../sudoku/techniques";
import { DiagonalSudokuCanon, buildDiagonalBoard, diagonalGeometry } from "./board";

/** Gate model for diagonal sudoku: the shared 9x9 unit model with the two diagonals. */
export const DiagonalSudokuModel = {
  fromCanon: (canon: DiagonalSudokuCanon): UnitModel => UnitModel.fromGeometry(diagonalGeometry(), canon.hints),
};

/**
 * Diagonal sudoku (type 63): the registration gate, and hints on the sudoku ladder over
 * the 9x9 geometry plus the two main diagonals. Cell ids are row * 9 + col, as sudoku.
 * solution_repr is `{ hints }`, the answer's shape, as sudoku.
 */
export const diagonalSudokuPlugin: SolverPlugin<DiagonalSudokuCanon, UnitBoard> = {
  puzzleType: 63,
  buildModel: (canon) => DiagonalSudokuModel.fromCanon(canon),
  serializeSolution: (grid) => ({ hints: grid }),
  buildBoard: (canon, values) => buildDiagonalBoard(canon, values),
  techniques: SUDOKU_TECHNIQUES,
  withEliminations: (board, eliminations) => board.withEliminations(eliminations),
  describePlacement: (board, cell, value) => `${board.geo.cellLabel(cell)} is ${value}.`,
};

export type { DiagonalSudokuCanon };
export { diagonalGeometry, buildDiagonalBoard };
