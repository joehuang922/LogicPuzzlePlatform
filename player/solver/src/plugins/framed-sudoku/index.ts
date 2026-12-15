import { SolverPlugin } from "../../types";
import { UnitBoard } from "../sudoku/units";
import { UnitModel } from "../sudoku/unitModel";
import { SUDOKU_TECHNIQUES } from "../sudoku/techniques";
import { FramedSudokuCanon, buildFramedBoard, framedCageList, framedCages, framedGeometry } from "./board";

/** Gate model for framed sudoku: the shared unit model over the 9x9 with its sum cages. */
export const FramedSudokuModel = {
  fromCanon: (canon: FramedSudokuCanon): UnitModel => UnitModel.fromGeometry(framedGeometry(canon), canon.hints),
};

/**
 * Framed sudoku (type 65): the registration gate, and hints on the sudoku ladder over the
 * standard 9x9 geometry with sum cages. A cage keeps in each cell only digits that some
 * completion of its sum uses: in the candidates (so a cage's last cell is a naked single)
 * and in the contradiction rung's propagation. Cell ids are row * 9 + col, as sudoku.
 * solution_repr is `{ hints }`, as sudoku.
 */
export const framedSudokuPlugin: SolverPlugin<FramedSudokuCanon, UnitBoard> = {
  puzzleType: 65,
  buildModel: (canon) => FramedSudokuModel.fromCanon(canon),
  serializeSolution: (grid) => ({ hints: grid }),
  buildBoard: (canon, values) => buildFramedBoard(canon, values),
  techniques: SUDOKU_TECHNIQUES,
  withEliminations: (board, eliminations) => board.withEliminations(eliminations),
  describePlacement: (board, cell, value) => `${board.geo.cellLabel(cell)} is ${value}.`,
};

export type { FramedSudokuCanon };
export { framedGeometry, framedCages, framedCageList, buildFramedBoard };
