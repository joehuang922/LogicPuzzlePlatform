import { SolverPlugin } from "../../types";
import { UnitBoard } from "../sudoku/units";
import { UnitModel } from "../sudoku/unitModel";
import { SUDOKU_TECHNIQUES } from "../sudoku/techniques";
import { JointSudokuCanon, buildJointBoard, jointGeometry } from "./board";

/** Gate model for joint sudoku: the shared unit model over the geometry with its pairs. */
export const JointSudokuModel = {
  fromCanon: (canon: JointSudokuCanon): UnitModel => UnitModel.fromGeometry(jointGeometry(canon), canon.hints),
};

/**
 * Joint sudoku (type 64): the registration gate, and hints on the sudoku ladder over the
 * boxless N x N geometry with every neighbour pair joined (consecutive) or apart (not
 * consecutive), which adds the joint rung and bounds the contradiction rung's trials.
 * Cell ids are row * N + col, as sudoku. solution_repr is `{ hints }`, as sudoku.
 */
export const jointSudokuPlugin: SolverPlugin<JointSudokuCanon, UnitBoard> = {
  puzzleType: 64,
  buildModel: (canon) => JointSudokuModel.fromCanon(canon),
  serializeSolution: (grid) => ({ hints: grid }),
  buildBoard: (canon, values) => buildJointBoard(canon, values),
  techniques: SUDOKU_TECHNIQUES,
  withEliminations: (board, eliminations) => board.withEliminations(eliminations),
  describePlacement: (board, cell, value) => `${board.geo.cellLabel(cell)} is ${value}.`,
};

export type { JointSudokuCanon };
export { jointGeometry, buildJointBoard };
