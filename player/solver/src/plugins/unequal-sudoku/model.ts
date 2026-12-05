import { UnitModel } from "../sudoku/unitModel";
import { UnequalSudokuCanon, unequalGeometry } from "./board";

/** Gate model for unequal sudoku: the shared 9x9 unit model over the geometry with signs. */
export const UnequalSudokuModel = {
  fromCanon: (canon: UnequalSudokuCanon): UnitModel => UnitModel.fromGeometry(unequalGeometry(canon), canon.hints),
};
