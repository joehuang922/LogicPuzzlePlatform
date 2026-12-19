import { sudokuDims, SudokuDims } from "@puzzle/solver";
import { DiffOneSudokuCanon } from "../types/canon";
import { jointSudokuConflicts } from "./jointSudokuRules";

// Diff-1 sudoku's rules (type 67, 一差ナンプレ): the standard 9x9 sudoku with 3x3 boxes.
// Cells across a double line differ by exactly 1; every other neighbouring pair differs
// by 2 or more. Joint sudoku's pair rule (jointHolds) on the boxed board. The Android
// engine ports these.

export const DIFF_ONE_N = 9;

/** The board's shape: always the standard 9x9 with 3x3 boxes. */
export const DIFF_ONE_DIMS: SudokuDims = sudokuDims({});

/**
 * Conflicts on a (partly) filled 9x9 grid: cells repeating a digit in a row, column or
 * box, or on either side of a broken pair; and the broken edges, keyed "r:row,col"
 * (the edge right of the cell) / "d:row,col" (the edge below it): a double line whose
 * digits aren't consecutive, or a plain edge whose digits are.
 */
export function diffOneSudokuConflicts(
  grid: number[][],
  canon: DiffOneSudokuCanon
): { cells: Set<string>; gaps: Set<string> } {
  return jointSudokuConflicts(grid, canon, DIFF_ONE_DIMS);
}

/** Is the grid full, every unit 1..9 once, and every pair right? */
export function diffOneSudokuSolved(grid: number[][], canon: DiffOneSudokuCanon): boolean {
  if (!grid.every((row) => row.every((v) => v > 0))) return false;
  const { cells, gaps } = diffOneSudokuConflicts(grid, canon);
  return cells.size === 0 && gaps.size === 0;
}

/**
 * The editor's format problems: none. Every edit keeps a 9x9 canon (the schema fixes the
 * shape), so there is nothing the API rejects beyond JSON Schema.
 */
export function diffOneSudokuFormatProblems(): string[] {
  return [];
}

/**
 * Misread warnings for a question (overridable): no givens; givens repeating in a unit;
 * givens across a double line that aren't consecutive; neighbouring givens without a
 * line that are. `cells` are the givens to mark red, keyed "col,row".
 */
export function diffOneSudokuWarnings(canon: DiffOneSudokuCanon): { messages: string[]; cells: Set<string> } {
  const messages: string[] = [];
  if (canon.hints.every((row) => row.every((v) => v === 0))) messages.push("No givens");
  const { cells, gaps } = diffOneSudokuConflicts(canon.hints, canon);
  const pairCells = new Set<string>();
  for (const g of gaps) {
    const [r, c] = g.slice(2).split(",").map(Number);
    pairCells.add(`${c},${r}`);
    pairCells.add(g[0] === "r" ? `${c + 1},${r}` : `${c},${r + 1}`);
  }
  if ([...cells].some((k) => !pairCells.has(k))) messages.push("Givens repeat a digit in a row, column or box");
  let joined = 0;
  let apart = 0;
  for (const g of gaps) {
    const [r, c] = g.slice(2).split(",").map(Number);
    const line = (g[0] === "r" ? canon.right : canon.down)[r]?.[c] ?? 0;
    if (line === 1) joined++;
    else apart++;
  }
  if (joined > 0) messages.push(`${joined} double line${joined > 1 ? "s join" : " joins"} givens that aren't consecutive`);
  if (apart > 0) messages.push(`${apart} pair${apart > 1 ? "s" : ""} of neighbouring givens without a double line ${apart > 1 ? "are" : "is"} consecutive`);
  return { messages, cells };
}
