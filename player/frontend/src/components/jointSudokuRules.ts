import { boxlessDims, sudokuGeometry, SudokuDims } from "@puzzle/solver";
import { JointSudokuCanon } from "../types/canon";

// Joint sudoku's rules (type 64): an N x N boxless sudoku where joined neighbours hold
// consecutive digits and unjoined neighbours never do. The Android engine ports these.

/** The board's shape: N x N (the side of hints), rows and columns only. */
export function jointDims(canon: JointSudokuCanon): SudokuDims {
  return boxlessDims(canon.hints.length);
}

/**
 * Does the pair across a gap hold? Joined (`joint` 1): the digits differ by 1; unjoined:
 * they don't. An empty cell (0) never breaks it.
 */
export function jointHolds(joint: number, a: number, b: number): boolean {
  if (a === 0 || b === 0) return true;
  return (Math.abs(a - b) === 1) === (joint === 1);
}

/**
 * Conflicts on a (partly) filled N x N grid: cells repeating a digit in a row or column
 * (or a box, when `dims` has boxes: diff-1 sudoku),
 * or on either side of a broken pair; and the broken pairs themselves, keyed
 * "r:row,col" (right gap) / "d:row,col" (down gap): a joint whose digits aren't
 * consecutive, or an unjoined pair whose digits are.
 */
export function jointSudokuConflicts(
  grid: number[][],
  canon: JointSudokuCanon,
  dims: SudokuDims = jointDims(canon)
): { cells: Set<string>; gaps: Set<string> } {
  const cells = new Set<string>();
  const gaps = new Set<string>();
  const n = canon.hints.length;
  for (const unit of sudokuGeometry(dims).units) {
    const seen = new Map<number, [number, number][]>();
    for (const id of unit) {
      const [r, c] = [Math.floor(id / n), id % n];
      const v = grid[r]?.[c] ?? 0;
      if (!v) continue;
      if (!seen.has(v)) seen.set(v, []);
      seen.get(v)!.push([r, c]);
    }
    for (const list of seen.values()) {
      if (list.length > 1) list.forEach(([r, c]) => cells.add(`${c},${r}`));
    }
  }
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const v = grid[r]?.[c] ?? 0;
      if (c < n - 1 && !jointHolds(canon.right[r]?.[c] ?? 0, v, grid[r]?.[c + 1] ?? 0)) {
        gaps.add(`r:${r},${c}`);
        cells.add(`${c},${r}`);
        cells.add(`${c + 1},${r}`);
      }
      if (r < n - 1 && !jointHolds(canon.down[r]?.[c] ?? 0, v, grid[r + 1]?.[c] ?? 0)) {
        gaps.add(`d:${r},${c}`);
        cells.add(`${c},${r}`);
        cells.add(`${c},${r + 1}`);
      }
    }
  }
  return { cells, gaps };
}

/** Is the grid full, every row and column 1..N once, and every pair right? */
export function jointSudokuSolved(grid: number[][], canon: JointSudokuCanon): boolean {
  const full = grid.every((row) => row.every((v) => v > 0));
  if (!full) return false;
  const { cells, gaps } = jointSudokuConflicts(grid, canon);
  return cells.size === 0 && gaps.size === 0;
}
