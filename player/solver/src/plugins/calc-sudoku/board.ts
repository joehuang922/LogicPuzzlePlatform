import { CellValues } from "../../types";
import { sudokuGeometry } from "../sudoku/board";
import { sudokuDims } from "../sudoku/dims";
import { Geometry, UnitBoard, withArithmetic, withSigns } from "../sudoku/units";

/**
 * Canonical calc sudoku (schemas/canon/calc-sudoku.json): unequal sudoku's board and
 * signs (right / down: 0 none, 1 this cell smaller, 2 larger), plus numbers in the same
 * gaps (right_num / down_num: 0 none, > 0 the two cells' sum, < 0 their difference in
 * either order). Pairs without a clue are unconstrained.
 */
export interface CalcSudokuCanon {
  room_width?: number;
  room_height?: number;
  boxes?: boolean;
  hints: number[][];
  right: number[][];
  down: number[][];
  right_num?: number[][];
  down_num?: number[][];
}

/** The board's sudoku geometry with its signs, sums and differences as pair relations. */
export function calcGeometry(canon: CalcSudokuCanon): Geometry {
  const dims = sudokuDims(canon);
  const N = dims.size;
  const less: [number, number][] = [];
  const sums: [number, number, number][] = [];
  const diffs: [number, number, number][] = [];
  const add = (a: number, b: number, sign: number | undefined, num: number | undefined) => {
    if (sign === 1) less.push([a, b]);
    else if (sign === 2) less.push([b, a]);
    if (num && num > 0) sums.push([a, b, num]);
    else if (num && num < 0) diffs.push([a, b, -num]);
  };
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const id = r * N + c;
      if (c < N - 1) add(id, id + 1, canon.right[r]?.[c], canon.right_num?.[r]?.[c]);
      if (r < N - 1) add(id, id + N, canon.down[r]?.[c], canon.down_num?.[r]?.[c]);
    }
  }
  return withArithmetic(withSigns(sudokuGeometry(dims), less), sums, diffs);
}

/** Givens win; otherwise the player's entry keyed "col,row". Pencil marks are ignored. */
export function buildCalcBoard(canon: CalcSudokuCanon, entered: CellValues): UnitBoard {
  const geo = calcGeometry(canon);
  const N = geo.digits;
  const values = Array.from({ length: geo.size }, (_, id) => {
    const r = Math.floor(id / N);
    const c = id % N;
    const hint = canon.hints[r]?.[c] ?? 0;
    const v = hint !== 0 ? hint : entered[`${c},${r}`] ?? 0;
    return v >= 1 && v <= N ? v : 0;
  });
  return UnitBoard.build(geo, values);
}
