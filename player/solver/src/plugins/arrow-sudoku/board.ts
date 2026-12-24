import { CellValues } from "../../types";
import { SUDOKU_GEOMETRY } from "../sudoku/board";
import { Geometry, UnitBoard, withArrows } from "../sudoku/units";

/**
 * Canonical arrow sudoku (schemas/canon/arrow-sudoku.json): a standard 9x9 sudoku with
 * arrows. Each arrow lists its [row, col] cells from the circle to the arrowhead; the
 * circle's digit is the sum of the other cells. Digits may repeat along an arrow where
 * its cells share no row, column or box.
 */
export interface ArrowSudokuCanon {
  hints: number[][];
  arrows: number[][][];
}

const N = 9;

/** The standard 9x9 geometry with the canon's arrows. */
export function arrowGeometry(canon: Pick<ArrowSudokuCanon, "arrows">): Geometry {
  return withArrows(
    SUDOKU_GEOMETRY,
    canon.arrows.map((arrow) => arrow.map(([r, c]) => r * N + c))
  );
}

/** Givens win; otherwise the player's entry keyed "col,row". Pencil marks are ignored. */
export function buildArrowBoard(canon: ArrowSudokuCanon, entered: CellValues): UnitBoard {
  const values = Array.from({ length: N * N }, (_, id) => {
    const r = Math.floor(id / N);
    const c = id % N;
    const hint = canon.hints[r]?.[c] ?? 0;
    const v = hint !== 0 ? hint : entered[`${c},${r}`] ?? 0;
    return v >= 1 && v <= N ? v : 0;
  });
  return UnitBoard.build(arrowGeometry(canon), values);
}
