import { SolverPlugin } from "../../types";
import { UnitBoard } from "../sudoku/units";
import { UnitModel } from "../sudoku/unitModel";
import { SUDOKU_TECHNIQUES } from "../sudoku/techniques";
import { DiffOneSudokuCanon, buildDiffOneBoard, diffOneGeometry } from "./board";

/** Gate model for diff-1 sudoku: the shared unit model over the boxed 9x9 with its pairs. */
export const DiffOneSudokuModel = {
  fromCanon: (canon: DiffOneSudokuCanon): UnitModel => UnitModel.fromGeometry(diffOneGeometry(canon), canon.hints),
};

/**
 * Diff-1 sudoku (type 67): the registration gate, and hints on the sudoku ladder over the
 * standard 9x9 boxed geometry with joint sudoku's pairs (joined: consecutive; apart: not),
 * which adds the joint rung. Cell ids are row * 9 + col. solution_repr is `{ hints }`.
 */
export const diffOneSudokuPlugin: SolverPlugin<DiffOneSudokuCanon, UnitBoard> = {
  puzzleType: 67,
  buildModel: (canon) => DiffOneSudokuModel.fromCanon(canon),
  serializeSolution: (grid) => ({ hints: grid }),
  buildBoard: (canon, values) => buildDiffOneBoard(canon, values),
  techniques: SUDOKU_TECHNIQUES,
  withEliminations: (board, eliminations) => board.withEliminations(eliminations),
  describePlacement: (board, cell, value) => `${board.geo.cellLabel(cell)} is ${value}.`,
};

export type { DiffOneSudokuCanon };
export { diffOneGeometry, buildDiffOneBoard };
