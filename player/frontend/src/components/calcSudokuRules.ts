import { sudokuDims, sudokuGeometry, SudokuDims } from "@puzzle/solver";
import { CalcSudokuCanon } from "../types/canon";

// Calc sudoku's rules (type 66): unequal sudoku's board, where a gap between two
// neighbours holds a sign (< / >), a sum (> 0) or a difference (< 0, either order), or
// nothing (no constraint). The Android engine ports these.

/** The board's shape: N x N, boxes per room_width / room_height, or none. */
export function calcDims(canon: CalcSudokuCanon): SudokuDims {
  return sudokuDims(canon);
}

/** The number in the gap right of (row, col) (`horizontal`) or below it; 0 = none. */
export function gapNumber(canon: CalcSudokuCanon, row: number, col: number, horizontal: boolean): number {
  return (horizontal ? canon.right_num : canon.down_num)?.[row]?.[col] ?? 0;
}

/** The sign in the gap right of (row, col) (`horizontal`) or below it; 0 = none. */
export function gapSign(canon: CalcSudokuCanon, row: number, col: number, horizontal: boolean): number {
  return (horizontal ? canon.right : canon.down)[row]?.[col] ?? 0;
}

/**
 * Does the pair (a, b) across a gap hold? `sign` 1: a < b, 2: a > b; `num` > 0: a + b =
 * num, < 0: |a - b| = -num. An empty cell (0) never breaks it.
 */
export function calcHolds(sign: number, num: number, a: number, b: number): boolean {
  if (a === 0 || b === 0) return true;
  if (sign === 1 && !(a < b)) return false;
  if (sign === 2 && !(a > b)) return false;
  if (num > 0 && a + b !== num) return false;
  if (num < 0 && Math.abs(a - b) !== -num) return false;
  return true;
}

/**
 * Conflicts on a (partly) filled N x N grid: cells repeating a digit in a row, column or
 * box, or on either side of a broken clue; and the broken clues themselves, keyed
 * "r:row,col" (right gap) / "d:row,col" (down gap).
 */
export function calcSudokuConflicts(
  grid: number[][],
  canon: CalcSudokuCanon
): { cells: Set<string>; gaps: Set<string> } {
  const cells = new Set<string>();
  const gaps = new Set<string>();
  const dims = calcDims(canon);
  const n = dims.size;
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
      if (c < n - 1 && !calcHolds(gapSign(canon, r, c, true), gapNumber(canon, r, c, true), v, grid[r]?.[c + 1] ?? 0)) {
        gaps.add(`r:${r},${c}`);
        cells.add(`${c},${r}`);
        cells.add(`${c + 1},${r}`);
      }
      if (r < n - 1 && !calcHolds(gapSign(canon, r, c, false), gapNumber(canon, r, c, false), v, grid[r + 1]?.[c] ?? 0)) {
        gaps.add(`d:${r},${c}`);
        cells.add(`${c},${r}`);
        cells.add(`${c},${r + 1}`);
      }
    }
  }
  return { cells, gaps };
}

/** Is the grid full, every unit 1..N once, and every clue right? */
export function calcSudokuSolved(grid: number[][], canon: CalcSudokuCanon): boolean {
  if (!grid.every((row) => row.every((v) => v > 0))) return false;
  const { cells, gaps } = calcSudokuConflicts(grid, canon);
  return cells.size === 0 && gaps.size === 0;
}

/** Is `num` a possible gap number on an N x N board (0 = none)? */
export function calcNumberInRange(num: number, n: number): boolean {
  if (num === 0) return true;
  return num > 0 ? num >= 3 && num <= 2 * n - 1 : -num <= n - 1;
}

/** A gap's label for problem lists: "R1C8-C9" (right) or "R1-R2C7" (down). */
export function gapLabel(row: number, col: number, horizontal: boolean): string {
  return horizontal ? `R${row + 1}C${col + 1}-C${col + 2}` : `R${row + 1}-R${row + 2}C${col + 1}`;
}

/**
 * Format problems (block saving; the API's checkCalcSudoku rejects them too): numbers
 * out of range for N, and gaps holding both a sign and a number. Each with its gap key.
 */
export function calcSudokuFormatProblems(canon: CalcSudokuCanon): { key: string; text: string }[] {
  const out: { key: string; text: string }[] = [];
  const n = canon.hints.length;
  for (const horizontal of [true, false]) {
    const rows = horizontal ? n : n - 1;
    const cols = horizontal ? n - 1 : n;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const num = gapNumber(canon, r, c, horizontal);
        if (num === 0) continue;
        const key = `${horizontal ? "r" : "d"}:${r},${c}`;
        const at = gapLabel(r, c, horizontal);
        if (!calcNumberInRange(num, n)) {
          out.push({
            key,
            text:
              num > 0
                ? `${at}: the sum ${num} can't be two different digits 1-${n} (3-${2 * n - 1})`
                : `${at}: the difference ${num} is too big for digits 1-${n} (-1 to -${n - 1})`,
          });
        }
        if (gapSign(canon, r, c, horizontal) !== 0) out.push({ key, text: `${at}: holds both a sign and a number` });
      }
    }
  }
  return out;
}
