import { SukoroAnswer, SukoroCanon } from "../types/canon";

// Sukoro (type 74). What a cell holds: 0 unset, 1-4 a number, 5 a circle (a number goes here,
// not known yet), 6 a cross (stays empty). Player values ("col,row" -> 1-6) never hold a
// given; a `board` below is the full grid with the givens filled in.

export const UNSET = 0;
export const MAX = 4;
export const CIRCLE = 5;
export const CROSS = 6;

export type Cell = [number, number];

export interface SukoroProblem {
  message: string;
  r: number;
  c: number;
}

const ORTHO: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function rowsOf(canon: SukoroCanon): number {
  return canon.cells.length;
}

export function colsOf(canon: SukoroCanon): number {
  return canon.cells[0]?.length ?? 0;
}

export function isGiven(canon: SukoroCanon, r: number, c: number): boolean {
  return (canon.cells[r]?.[c] ?? 0) > 0;
}

export const isNumber = (v: number | undefined): boolean => v !== undefined && v >= 1 && v <= MAX;

/** Holds a number, known or not. */
const isFilled = (v: number | undefined): boolean => isNumber(v) || v === CIRCLE;

/** Player values that belong to this board: a number or mark on a cell without a given. */
export function cleanValues(canon: SukoroCanon, values: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, v] of Object.entries(values)) {
    const m = /^(\d+),(\d+)$/.exec(key);
    if (!m || !Number.isInteger(v) || v < 1 || v > CROSS) continue;
    if (canon.cells[Number(m[2])]?.[Number(m[1])] === 0) out[key] = v;
  }
  return out;
}

export function boardOf(canon: SukoroCanon, values: Record<string, number>): number[][] {
  const clean = cleanValues(canon, values);
  return canon.cells.map((row, r) => row.map((v, c) => (v > 0 ? v : clean[`${c},${r}`] ?? UNSET)));
}

/** { numbers, marks }: the givens and the player's numbers, and 1 circle / 2 cross. */
export function toAnswer(canon: SukoroCanon, values: Record<string, number>): SukoroAnswer {
  const board = boardOf(canon, values);
  return {
    numbers: board.map((row) => row.map((v) => (isNumber(v) ? v : 0))),
    marks: board.map((row) => row.map((v) => (v === CIRCLE ? 1 : v === CROSS ? 2 : 0))),
  };
}

export function fromAnswer(canon: SukoroCanon, answer: SukoroAnswer | undefined): Record<string, number> {
  const values: Record<string, number> = {};
  canon.cells.forEach((row, r) =>
    row.forEach((_, c) => {
      const mark = answer?.marks?.[r]?.[c];
      const v = answer?.numbers?.[r]?.[c] || (mark === 1 ? CIRCLE : mark === 2 ? CROSS : UNSET);
      if (v) values[`${c},${r}`] = v;
    })
  );
  return cleanValues(canon, values);
}

/** How many orthogonal neighbours of (r, c) on the board pass. */
function countAround(board: number[][], r: number, c: number, pass: (v: number) => boolean): number {
  return ORTHO.filter(([dr, dc]) => {
    const v = board[r + dr]?.[c + dc];
    return v !== undefined && pass(v);
  }).length;
}

/** The orthogonally connected groups of cells that pass, in reading order of their first cell. */
function groups(board: number[][], pass: (v: number) => boolean): Cell[][] {
  const seen = board.map((row) => row.map((v) => !pass(v)));
  const out: Cell[][] = [];
  board.forEach((row, r) =>
    row.forEach((_, c) => {
      if (seen[r][c]) return;
      seen[r][c] = true;
      const group: Cell[] = [[r, c]];
      for (const [y, x] of group) {
        for (const [dr, dc] of ORTHO) {
          if (seen[y + dr]?.[x + dc] !== false) continue;
          seen[y + dr][x + dc] = true;
          group.push([y + dr, x + dc]);
        }
      }
      out.push(group);
    })
  );
  return out;
}

const equalNeighbour = (board: number[][], r: number, c: number): boolean =>
  countAround(board, r, c, (v) => v === board[r][c]) > 0;

/** Every number counts its numbered neighbours, equal numbers stay apart, all are one group. */
export function validateSukoro(canon: SukoroCanon, values: Record<string, number>): boolean {
  const board = boardOf(canon, values);
  return (
    board.every((row, r) =>
      row.every((v, c) => !isNumber(v) || (countAround(board, r, c, isNumber) === v && !equalNeighbour(board, r, c)))
    ) && groups(board, isNumber).length === 1
  );
}

/**
 * Cells that are already wrong (Errors: On), as "r,c": equal numbers side by side, a number
 * with too many filled neighbours or too few that can still be filled, and numbers and
 * circles that crosses cut off from the largest group.
 */
export function brokenCells(canon: SukoroCanon, values: Record<string, number>): Set<string> {
  const board = boardOf(canon, values);
  const out = new Set<string>();
  board.forEach((row, r) =>
    row.forEach((v, c) => {
      if (!isNumber(v)) return;
      const least = countAround(board, r, c, isFilled);
      const most = countAround(board, r, c, (n) => n !== CROSS);
      if (least > v || most < v || equalNeighbour(board, r, c)) out.add(`${r},${c}`);
    })
  );
  const parts = groups(board, (v) => v !== CROSS)
    .map((group) => group.filter(([r, c]) => isFilled(board[r][c])))
    .filter((part) => part.length > 0);
  const main = parts.findIndex((part) => part.length === Math.max(...parts.map((p) => p.length)));
  parts.forEach((part, i) => {
    if (i !== main) part.forEach(([r, c]) => out.add(`${r},${c}`));
  });
  return out;
}

/** Cells without a given that hold a number or a cross, over all of them, 0-100. */
export function sukoroProgress(canon: SukoroCanon, values: Record<string, number>): number {
  const total = canon.cells.flat().filter((v) => v === 0).length;
  const decided = Object.values(cleanValues(canon, values)).filter((v) => v !== CIRCLE).length;
  return total === 0 ? 0 : (decided / total) * 100;
}

/** Format problems: what the API rejects. A board with any can't be saved. */
export function sukoroFormatProblems(canon: SukoroCanon): SukoroProblem[] {
  const problems: SukoroProblem[] = [];
  const cols = colsOf(canon);
  canon.cells.forEach((row, r) => {
    if (row.length !== cols) problems.push({ message: `Row ${r + 1} has ${row.length} cells, not ${cols}`, r, c: 0 });
    row.forEach((v, c) => {
      if (v !== 0 && !(Number.isInteger(v) && isNumber(v))) {
        problems.push({ message: `R${r + 1}C${c + 1}: ${v} is not a number from 1 to ${MAX}`, r, c });
      }
    });
  });
  return problems;
}

/** Misread warnings: suspicious but saveable once overridden. */
export function sukoroWarnings(canon: SukoroCanon): SukoroProblem[] {
  const out: SukoroProblem[] = [];
  let count = 0;
  canon.cells.forEach((row, r) =>
    row.forEach((v, c) => {
      if (!isNumber(v)) return;
      count++;
      const near = countAround(canon.cells, r, c, () => true);
      if (v > near) out.push({ message: `R${r + 1}C${c + 1}: ${v} is more than its ${near} neighbours`, r, c });
      if (equalNeighbour(canon.cells, r, c)) out.push({ message: `R${r + 1}C${c + 1}: next to another ${v}`, r, c });
    })
  );
  if (count === 0) out.unshift({ message: "No givens", r: 0, c: 0 });
  return out;
}
