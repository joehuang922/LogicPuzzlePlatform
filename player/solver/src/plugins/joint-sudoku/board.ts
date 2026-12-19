import { CellValues } from "../../types";
import { sudokuGeometry } from "../sudoku/board";
import { boxlessDims } from "../sudoku/dims";
import { Geometry, UnitBoard, withJoints } from "../sudoku/units";

/**
 * Canonical joint sudoku (schemas/canon/joint-sudoku.json): an N x N boxless sudoku
 * (rows and columns only, N the side of hints) with joints between neighbours.
 * right[r][c] = 1 joins (r,c) and (r,c+1), down[r][c] = 1 joins (r,c) and (r+1,c).
 * Joined cells hold consecutive digits; unjoined neighbours never do.
 */
export interface JointSudokuCanon {
  hints: number[][];
  right: number[][];
  down: number[][];
}

/**
 * `geo` (an N x N sudoku geometry) with every neighbour pair of the joint grids: joined
 * (`right` / `down` 1), or apart. Diff-1 sudoku (type 67) uses it on the boxed 9x9.
 */
export function withJointGrids(geo: Geometry, canon: JointSudokuCanon): Geometry {
  const N = canon.hints.length;
  const joints: [number, number][] = [];
  const apart: [number, number][] = [];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const id = r * N + c;
      if (c < N - 1) (canon.right[r]?.[c] === 1 ? joints : apart).push([id, id + 1]);
      if (r < N - 1) (canon.down[r]?.[c] === 1 ? joints : apart).push([id, id + N]);
    }
  }
  return withJoints(geo, joints, apart);
}

/** The boxless N x N geometry with every neighbour pair: joined, or apart. */
export function jointGeometry(canon: JointSudokuCanon): Geometry {
  return withJointGrids(sudokuGeometry(boxlessDims(canon.hints.length)), canon);
}

/** Givens win; otherwise the player's entry keyed "col,row". Pencil marks are ignored. */
export function buildJointBoard(canon: JointSudokuCanon, entered: CellValues, geo = jointGeometry(canon)): UnitBoard {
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
