import { CellValues } from "../../types";
import { sudokuGeometry } from "../sudoku/board";
import { sudokuDims } from "../sudoku/dims";
import { Geometry, UnitBoard, withSigns } from "../sudoku/units";

/**
 * Canonical unequal sudoku (schemas/canon/unequal-sudoku.json): an N x N sudoku with
 * inequality signs between neighbours. right[r][c] is the sign between (r,c) and
 * (r,c+1), down[r][c] between (r,c) and (r+1,c); 0 none, 1 this cell smaller, 2 larger.
 * Boxes are room_width x room_height (default 3x3, the 9x9 board); `boxes: false`
 * drops them (rows and columns only) and N is the hints' side, as the 6x6 minis.
 */
export interface UnequalSudokuCanon {
  room_width?: number;
  room_height?: number;
  boxes?: boolean;
  hints: number[][];
  right: number[][];
  down: number[][];
}

/** The board's sudoku geometry with the canon's signs as [smaller, larger] cell pairs. */
export function unequalGeometry(canon: UnequalSudokuCanon): Geometry {
  const dims = sudokuDims(canon);
  const N = dims.size;
  const less: [number, number][] = [];
  const add = (a: number, b: number, sign: number | undefined) => {
    if (sign === 1) less.push([a, b]);
    else if (sign === 2) less.push([b, a]);
  };
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const id = r * N + c;
      if (c < N - 1) add(id, id + 1, canon.right[r]?.[c]);
      if (r < N - 1) add(id, id + N, canon.down[r]?.[c]);
    }
  }
  return withSigns(sudokuGeometry(dims), less);
}

/** Givens win; otherwise the player's entry keyed "col,row". Pencil marks are ignored. */
export function buildUnequalBoard(canon: UnequalSudokuCanon, entered: CellValues): UnitBoard {
  const geo = unequalGeometry(canon);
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
