/**
 * Arrow sudoku (type 72): a standard 9x9 sudoku with arrows. The digit in an arrow's
 * circle (its first cell) is the sum of the digits in its other cells; digits may repeat
 * along an arrow where the sudoku rules allow. This file holds the board's sum check, the
 * editor's format problems (mirrored by the API's semanticChecks[72] and Android's
 * ArrowSudokuAuthoring), its misread warnings, and the arrow-drawing drag.
 */
import { ArrowSudokuCanon } from "../types/canon";
import { conflictCells } from "./sudokuRules";

export const ARROW_SIZE = 9;

/** An arrow: [row, col] cells from the circle to the arrowhead. */
export type Arrow = number[][];

const keyOf = ([r, c]: number[]) => `${c},${r}`;

/**
 * Arrows the grid already breaks (`grid[row][col]`, 0 = empty). With the circle filled: a
 * full arrow that misses it, or filled digits plus 1 per empty cell over it. With the
 * circle empty: a sum that must go over 9. Returns the arrows' indices and their filled
 * cells.
 */
export function brokenArrows(arrows: Arrow[], grid: number[][]): { cells: Set<string>; arrows: Set<number> } {
  const cells = new Set<string>();
  const broken = new Set<number>();
  arrows.forEach((arrow, i) => {
    const digits = arrow.map(([r, c]) => grid[r]?.[c] ?? 0);
    const circle = digits[0] ?? 0;
    const rest = digits.slice(1);
    if (rest.length === 0) return;
    const empty = rest.filter((v) => v === 0).length;
    const least = rest.reduce((a, b) => a + b, 0) + empty;
    if (circle > 0 && empty === 0 ? least === circle : least <= (circle || 9)) return;
    broken.add(i);
    arrow.forEach((cell, j) => {
      if (digits[j] > 0) cells.add(keyOf(cell));
    });
  });
  return { cells, arrows: broken };
}

export interface ArrowProblem {
  message: string;
  /** Cells to mark, as "col,row" keys. */
  cells: string[];
}

/**
 * Layout problems that block saving (the API rejects them too): an arrow with no cell
 * after its circle, a cell off the board, a step between cells that aren't neighbours, a
 * cell used twice (by one arrow or two).
 */
export function arrowSudokuFormatProblems(canon: ArrowSudokuCanon): ArrowProblem[] {
  const short: string[] = [];
  const off: string[] = [];
  const jumps: string[] = [];
  const shared: string[] = [];
  const seen = new Set<string>();
  for (const arrow of canon.arrows) {
    if (arrow.length < 2) short.push(...arrow.map(keyOf));
    arrow.forEach((cell, j) => {
      const [r, c] = cell;
      const key = keyOf(cell);
      if (r < 0 || c < 0 || r >= ARROW_SIZE || c >= ARROW_SIZE) off.push(key);
      if (j > 0) {
        const [pr, pc] = arrow[j - 1];
        if (Math.max(Math.abs(pr - r), Math.abs(pc - c)) !== 1) jumps.push(keyOf(arrow[j - 1]), key);
      }
      if (seen.has(key)) shared.push(key);
      seen.add(key);
    });
  }
  const problems: ArrowProblem[] = [];
  const add = (message: string, cells: string[], found = cells.length > 0) => {
    if (found) problems.push({ message, cells: [...new Set(cells)] });
  };
  add("An arrow needs a circle and at least one more cell", short, canon.arrows.some((a) => a.length < 2));
  add("An arrow leaves the board", off);
  add("An arrow jumps between cells that aren't neighbours", jumps);
  add("A cell is used twice by arrows", shared);
  return problems;
}

/** The least sum an arrow's cells after its circle can have, with different digits where two share a row, column or box. */
export function leastArrowSum(arrow: Arrow): number {
  const cells = arrow.slice(1);
  const peers = (a: number[], b: number[]) =>
    a[0] === b[0] ||
    a[1] === b[1] ||
    (Math.floor(a[0] / 3) === Math.floor(b[0] / 3) && Math.floor(a[1] / 3) === Math.floor(b[1] / 3));
  let best = Infinity;
  const digits: number[] = [];
  const place = (sum: number) => {
    const i = digits.length;
    if (sum + cells.length - i >= best) return;
    if (i === cells.length) {
      best = sum;
      return;
    }
    for (let v = 1; v <= ARROW_SIZE; v++) {
      if (digits.some((w, j) => w === v && peers(cells[i], cells[j]))) continue;
      digits.push(v);
      place(sum + v);
      digits.pop();
    }
  };
  // More than nine cells sum to over 9 whatever they hold.
  if (cells.length > ARROW_SIZE) return cells.length;
  place(0);
  return best;
}

/**
 * Likely misreads (warnings, overridable): givens that repeat in a row, column or box; an
 * arrow too long to add up to 9 or less; givens that break an arrow; no arrows; no givens.
 */
export function arrowSudokuWarnings(canon: ArrowSudokuCanon): ArrowProblem[] {
  const warnings: ArrowProblem[] = [];
  const repeated = conflictCells({ roomWidth: 3, roomHeight: 3, size: ARROW_SIZE }, canon.hints);
  if (repeated.size > 0) warnings.push({ message: "Givens repeat in a row, column or box", cells: [...repeated] });
  const long = canon.arrows.filter((a) => leastArrowSum(a) > 9);
  if (long.length > 0) warnings.push({ message: "An arrow's digits can't add up to 9 or less", cells: long.flat().map(keyOf) });
  const broken = brokenArrows(canon.arrows, canon.hints);
  if (broken.cells.size > 0) warnings.push({ message: "Givens break an arrow's sum", cells: [...broken.cells] });
  if (canon.arrows.length === 0) warnings.push({ message: "No arrows", cells: [] });
  if (canon.hints.every((row) => row.every((v) => v === 0))) warnings.push({ message: "No givens", cells: [] });
  return warnings;
}

/**
 * The cell a drag at (x, y), in cells from the board's corner, has reached: only near a
 * cell's centre, so a diagonal drag doesn't pick up the cells whose corner it clips.
 */
export function arrowCellAt(x: number, y: number): [number, number] | null {
  const c = Math.floor(x);
  const r = Math.floor(y);
  if (r < 0 || c < 0 || r >= ARROW_SIZE || c >= ARROW_SIZE) return null;
  return Math.hypot(x - c - 0.5, y - r - 0.5) <= 0.35 ? [r, c] : null;
}

/** The arrow being drawn after the drag reaches `cell`: one more step, or one back. */
export function extendArrow(draft: Arrow, cell: [number, number]): Arrow {
  const [r, c] = cell;
  const last = draft[draft.length - 1];
  const prev = draft[draft.length - 2];
  if (prev && prev[0] === r && prev[1] === c) return draft.slice(0, -1);
  if (Math.max(Math.abs(last[0] - r), Math.abs(last[1] - c)) !== 1) return draft;
  if (draft.some(([dr, dc]) => dr === r && dc === c)) return draft;
  return [...draft, [r, c]];
}

export function emptyArrowCanon(): ArrowSudokuCanon {
  return { hints: Array.from({ length: ARROW_SIZE }, () => Array(ARROW_SIZE).fill(0)), arrows: [] };
}
