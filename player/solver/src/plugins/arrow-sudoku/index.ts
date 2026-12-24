import { SolverPlugin } from "../../types";
import { UnitBoard } from "../sudoku/units";
import { UnitModel } from "../sudoku/unitModel";
import { SUDOKU_TECHNIQUES } from "../sudoku/techniques";
import { ArrowSudokuCanon, arrowGeometry, buildArrowBoard } from "./board";

/** Gate model for arrow sudoku: the shared unit model over the 9x9 with its arrows. */
export const ArrowSudokuModel = {
  fromCanon: (canon: ArrowSudokuCanon): UnitModel => UnitModel.fromGeometry(arrowGeometry(canon), canon.hints),
};

/**
 * Arrow sudoku (type 72): the registration gate, and hints on the sudoku ladder over the
 * standard 9x9 geometry with arrows. An arrow keeps in each cell (its circle included)
 * only digits that some completion of the sum uses: in the candidates and in the
 * contradiction rung's propagation. Cell ids are row * 9 + col, as sudoku.
 * solution_repr is `{ hints }`, as sudoku.
 */
export const arrowSudokuPlugin: SolverPlugin<ArrowSudokuCanon, UnitBoard> = {
  puzzleType: 72,
  buildModel: (canon) => ArrowSudokuModel.fromCanon(canon),
  serializeSolution: (grid) => ({ hints: grid }),
  buildBoard: (canon, values) => buildArrowBoard(canon, values),
  techniques: SUDOKU_TECHNIQUES,
  withEliminations: (board, eliminations) => board.withEliminations(eliminations),
  describePlacement: (board, cell, value) => `${board.geo.cellLabel(cell)} is ${value}.`,
};

export type { ArrowSudokuCanon };
export { arrowGeometry, buildArrowBoard };
