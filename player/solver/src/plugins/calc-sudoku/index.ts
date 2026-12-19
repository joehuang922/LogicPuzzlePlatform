import { SolverPlugin } from "../../types";
import { UnitBoard } from "../sudoku/units";
import { UnitModel } from "../sudoku/unitModel";
import { SUDOKU_TECHNIQUES } from "../sudoku/techniques";
import { CalcSudokuCanon, buildCalcBoard, calcGeometry } from "./board";

/** Gate model for calc sudoku: the shared unit model over the geometry with its pairs. */
export const CalcSudokuModel = {
  fromCanon: (canon: CalcSudokuCanon): UnitModel => UnitModel.fromGeometry(calcGeometry(canon), canon.hints),
};

/**
 * Calc sudoku (type 66): the registration gate, and hints on the sudoku ladder over the
 * board's geometry with its signs (inequality rung) and its sums and differences
 * (arithmetic rung), all of which also bound the contradiction rung's trials. Cell ids
 * are row * N + col, as sudoku. solution_repr is `{ hints }`, as sudoku.
 */
export const calcSudokuPlugin: SolverPlugin<CalcSudokuCanon, UnitBoard> = {
  puzzleType: 66,
  buildModel: (canon) => CalcSudokuModel.fromCanon(canon),
  serializeSolution: (grid) => ({ hints: grid }),
  buildBoard: (canon, values) => buildCalcBoard(canon, values),
  techniques: SUDOKU_TECHNIQUES,
  withEliminations: (board, eliminations) => board.withEliminations(eliminations),
  describePlacement: (board, cell, value) => `${board.geo.cellLabel(cell)} is ${value}.`,
};

export type { CalcSudokuCanon };
export { calcGeometry, buildCalcBoard };
