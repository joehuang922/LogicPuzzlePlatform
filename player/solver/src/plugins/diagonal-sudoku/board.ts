import { CellValues } from "../../types";
import { cellLabel } from "../sudoku/board";
import { Geometry, UnitBoard, geometry } from "../sudoku/units";

/**
 * Canonical diagonal sudoku (schemas/canon/diagonal-sudoku.json): a 9x9 sudoku with 3x3
 * boxes whose two main diagonals, (i, i) and (i, 8 - i), also hold 1-9 once each.
 */
export interface DiagonalSudokuCanon {
  hints: number[][];
}

const N = 9;

let cached: Geometry | null = null;

/**
 * Rows, columns, boxes, then the main diagonal and the anti-diagonal as "diag" units.
 * The ladder treats a diagonal as a line: locked candidates point from a box into a
 * diagonal and claim from a diagonal into a box.
 */
export function diagonalGeometry(): Geometry {
  if (cached) return cached;
  const units: number[][] = [];
  for (let r = 0; r < N; r++) units.push(Array.from({ length: N }, (_, c) => r * N + c));
  for (let c = 0; c < N; c++) units.push(Array.from({ length: N }, (_, r) => r * N + c));
  for (let b = 0; b < N; b++) {
    const r0 = Math.floor(b / 3) * 3;
    const c0 = (b % 3) * 3;
    units.push(Array.from({ length: N }, (_, k) => (r0 + Math.floor(k / 3)) * N + c0 + (k % 3)));
  }
  units.push(Array.from({ length: N }, (_, i) => i * N + i));
  units.push(Array.from({ length: N }, (_, i) => i * N + (N - 1 - i)));
  cached = geometry(
    N * N,
    units,
    units.map((_, u) => (u < N ? "row" : u < 2 * N ? "col" : u < 3 * N ? "box" : "diag")),
    (id) => `${id % N},${Math.floor(id / N)}`,
    (id) => cellLabel(id, N),
    (u) =>
      u < N
        ? `row ${u + 1}`
        : u < 2 * N
        ? `column ${u - N + 1}`
        : u < 3 * N
        ? `box ${u - 2 * N + 1}`
        : u === 3 * N
        ? "the main diagonal"
        : "the anti-diagonal"
  );
  return cached;
}

/** Givens win; otherwise the player's entry keyed "col,row". Pencil marks are ignored. */
export function buildDiagonalBoard(canon: DiagonalSudokuCanon, entered: CellValues): UnitBoard {
  const values = Array.from({ length: N * N }, (_, id) => {
    const r = Math.floor(id / N);
    const c = id % N;
    const hint = canon.hints[r]?.[c] ?? 0;
    const v = hint !== 0 ? hint : entered[`${c},${r}`] ?? 0;
    return v >= 1 && v <= N ? v : 0;
  });
  return UnitBoard.build(diagonalGeometry(), values);
}
