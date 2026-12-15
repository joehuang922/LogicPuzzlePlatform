/**
 * Framed sudoku (type 65): a standard 9x9 sudoku with cages (frames) outlined by dashed
 * lines, each carrying its sum on its first cell. Unlike killer sudoku, a cage adds no
 * "different digits" rule of its own: only its sum. Cage ids come from the solver's
 * `framedCages`; this file adds the board's cage checks, the editor's format problems
 * (mirrored by the API's semanticChecks[65] and Android's FramedSudokuAuthoring) and the
 * editor's misread warnings.
 */
import { framedCages } from "@puzzle/solver";
import { FramedSudokuCanon } from "../types/canon";
import { conflictCells } from "./sudokuRules";

export const FRAMED_SIZE = 9;

export { framedCages };

type Edges = FramedSudokuCanon["edges"];

export interface FramedCage {
  /** Cells as "col,row" keys, in reading order. */
  cells: string[];
  /** The sum on the cage's first cell; mid-edit, the first sum in it, or 0. */
  sum: number;
  /** The key of the cell that carries (or should carry) the sum: the first cell. */
  head: string;
}

/** Every cage, in reading order of its first cell. */
export function framedCageList(canon: { sums: number[][]; edges: Edges }): FramedCage[] {
  const n = FRAMED_SIZE;
  const ids = framedCages(canon.edges);
  const list: FramedCage[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const key = `${c},${r}`;
      const cage = (list[ids[r][c]] ??= { cells: [], sum: 0, head: key });
      cage.cells.push(key);
      const s = canon.sums[r]?.[c] ?? 0;
      if (s > 0 && cage.sum === 0) cage.sum = s;
    }
  }
  return list;
}

/**
 * Cages the grid already breaks (`grid[row][col]`, 0 = empty): a full cage whose digits
 * miss its sum, or one whose filled digits plus 1 per empty cell already exceed it.
 * Returns the broken cages' cells and their heads (to redden the sum).
 */
export function brokenCages(cages: FramedCage[], grid: number[][]): { cells: Set<string>; heads: Set<string> } {
  const cells = new Set<string>();
  const heads = new Set<string>();
  for (const cage of cages) {
    if (cage.sum <= 0) continue;
    let total = 0;
    let empty = 0;
    for (const key of cage.cells) {
      const [c, r] = key.split(",").map(Number);
      const v = grid[r]?.[c] ?? 0;
      if (v > 0) total += v;
      else empty++;
    }
    const broken = empty === 0 ? total !== cage.sum : total + empty > cage.sum;
    if (broken) {
      heads.add(cage.head);
      // Mark the filled cells: they're what the player can change.
      for (const key of cage.cells) {
        const [c, r] = key.split(",").map(Number);
        if ((grid[r]?.[c] ?? 0) > 0) cells.add(key);
      }
    }
  }
  return { cells, heads };
}

export interface FramedFormatProblem {
  message: string;
  /** Cells to mark, as "col,row" keys. */
  cells: string[];
}

/**
 * Layout problems that block saving (the API rejects them too): a wall with the same cage
 * on both sides, a cage with no sum, a cage with two or more sums, a sum not on its
 * cage's first cell. The board may hold these mid-edit; they're listed and marked, never
 * refused or fixed.
 */
export function framedSudokuFormatProblems(canon: FramedSudokuCanon): FramedFormatProblem[] {
  const n = FRAMED_SIZE;
  const { h, v } = canon.edges;
  const ids = framedCages(canon.edges);
  const problems: FramedFormatProblem[] = [];
  const dangling: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (r < n - 1 && h[r]?.[c] === 1 && ids[r][c] === ids[r + 1][c]) dangling.push(`${c},${r}`, `${c},${r + 1}`);
      if (c < n - 1 && v[r]?.[c] === 1 && ids[r][c] === ids[r][c + 1]) dangling.push(`${c},${r}`, `${c + 1},${r}`);
    }
  }
  if (dangling.length > 0) {
    problems.push({ message: "A cage wall doesn't close off a cage (same cage on both sides)", cells: [...new Set(dangling)] });
  }
  const noSum: string[] = [];
  const manySums: string[] = [];
  const offHead: string[] = [];
  for (const cage of framedCageList(canon)) {
    const summed = cage.cells.filter((key) => {
      const [c, r] = key.split(",").map(Number);
      return (canon.sums[r]?.[c] ?? 0) > 0;
    });
    if (summed.length === 0) noSum.push(...cage.cells);
    else if (summed.length > 1) manySums.push(...summed);
    else if (summed[0] !== cage.head) offHead.push(summed[0], cage.head);
  }
  if (noSum.length > 0) problems.push({ message: "A cage has no sum", cells: noSum });
  if (manySums.length > 0) problems.push({ message: "A cage has more than one sum", cells: manySums });
  if (offHead.length > 0) {
    problems.push({ message: "A cage's sum must sit on its first cell (top row, leftmost)", cells: offHead });
  }
  return problems;
}

/**
 * Likely misreads (warnings, overridable): givens that repeat in a row, column or box;
 * a sum its cage can't reach (below 1 per cell, above 9 per cell); givens that already
 * break their cage's sum; no givens and no cages to speak of.
 */
export function framedSudokuWarnings(canon: FramedSudokuCanon): FramedFormatProblem[] {
  const warnings: FramedFormatProblem[] = [];
  const repeated = conflictCells({ roomWidth: 3, roomHeight: 3, size: FRAMED_SIZE }, canon.hints);
  if (repeated.size > 0) warnings.push({ message: "Givens repeat in a row, column or box", cells: [...repeated] });
  const cages = framedCageList(canon);
  const unreachable = cages.filter((c) => c.sum > 0 && (c.sum < c.cells.length || c.sum > 9 * c.cells.length));
  if (unreachable.length > 0) {
    warnings.push({ message: "A sum its cage can't reach (check the sum or the cage)", cells: unreachable.map((c) => c.head) });
  }
  // Every digit sits in one cage, so the sums of a fully summed board add up to
  // nine rows of 1-9: a misread sum (a clipped 13 read as 10) shows here.
  const total = cages.reduce((t, c) => t + c.sum, 0);
  if (cages.length > 0 && cages.every((c) => c.sum > 0) && total !== 405) {
    warnings.push({ message: `The sums add up to ${total}, not 405 (check each sum)`, cells: cages.map((c) => c.head) });
  }
  const broken = brokenCages(cages, canon.hints);
  if (broken.heads.size > 0) {
    warnings.push({ message: "Givens break their cage's sum", cells: [...broken.heads, ...broken.cells] });
  }
  if (canon.hints.every((row) => row.every((v) => v === 0)) && cages.length <= 1) {
    warnings.push({ message: "No givens and no cages", cells: [] });
  }
  return warnings;
}

/** An empty board: no givens, one sumless cage per cell (every wall up). */
export function emptyFramedCanon(): FramedSudokuCanon {
  const n = FRAMED_SIZE;
  return {
    hints: Array.from({ length: n }, () => Array(n).fill(0)),
    sums: Array.from({ length: n }, () => Array(n).fill(0)),
    edges: {
      h: Array.from({ length: n - 1 }, () => Array(n).fill(1)),
      v: Array.from({ length: n }, () => Array(n - 1).fill(1)),
    },
  };
}
