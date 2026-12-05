import { SolverPlugin } from "../../types";
import { UnitBoard } from "../sudoku/units";
import { UnitModel } from "../sudoku/unitModel";
import { SUDOKU_TECHNIQUES } from "../sudoku/techniques";
import { ZigzagSudokuCanon, buildZigzagBoard, zigzagGeometry, zigzagRooms } from "./board";

/** Gate model for zigzag sudoku: the shared 9x9 unit model over the room geometry. */
export const ZigzagSudokuModel = {
  fromCanon: (canon: ZigzagSudokuCanon): UnitModel => UnitModel.fromGeometry(zigzagGeometry(canon), canon.hints),
};

/**
 * Zigzag sudoku (type 52): the registration gate, and hints on the sudoku ladder over a
 * 9x9 geometry whose box units are the canon's rooms. Cell ids are row * 9 + col, as
 * sudoku. solution_repr is `{ hints }`, the answer's shape, as sudoku.
 */
export const zigzagSudokuPlugin: SolverPlugin<ZigzagSudokuCanon, UnitBoard> = {
  puzzleType: 52,
  buildModel: (canon) => ZigzagSudokuModel.fromCanon(canon),
  serializeSolution: (grid) => ({ hints: grid }),
  buildBoard: (canon, values) => buildZigzagBoard(canon, values),
  techniques: SUDOKU_TECHNIQUES,
  withEliminations: (board, eliminations) => board.withEliminations(eliminations),
  describePlacement: (board, cell, value) => `${board.geo.cellLabel(cell)} is ${value}.`,
};

export type { ZigzagSudokuCanon };
export { zigzagGeometry, zigzagRooms, buildZigzagBoard };
