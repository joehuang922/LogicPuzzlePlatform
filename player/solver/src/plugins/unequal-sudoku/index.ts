import { SolverPlugin } from "../../types";
import { UnitBoard } from "../sudoku/units";
import { SUDOKU_TECHNIQUES } from "../sudoku/techniques";
import { UnequalSudokuModel } from "./model";
import { UnequalSudokuCanon, buildUnequalBoard, unequalGeometry } from "./board";

/**
 * Unequal sudoku (type 29): the registration gate, and hints on the sudoku ladder over
 * the board's geometry (N x N, boxed or boxless) with the canon's signs (which add the
 * inequality rung and bound the contradiction rung's trials). Cell ids are row * N + col,
 * as sudoku. solution_repr is
 * `{ hints }`, the answer's shape, as sudoku.
 */
export const unequalSudokuPlugin: SolverPlugin<UnequalSudokuCanon, UnitBoard> = {
  puzzleType: 29,
  buildModel: (canon) => UnequalSudokuModel.fromCanon(canon),
  serializeSolution: (grid) => ({ hints: grid }),
  buildBoard: (canon, values) => buildUnequalBoard(canon, values),
  techniques: SUDOKU_TECHNIQUES,
  withEliminations: (board, eliminations) => board.withEliminations(eliminations),
  describePlacement: (board, cell, value) => `${board.geo.cellLabel(cell)} is ${value}.`,
};

export type { UnequalSudokuCanon };
export { UnequalSudokuModel, unequalGeometry, buildUnequalBoard };
