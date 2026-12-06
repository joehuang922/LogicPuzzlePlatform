/**
 * Chain sudoku (type 53): an N x N boxless sudoku whose chains (cells joined by links of
 * one style) take the place of boxes. The chains and the format problems come from the
 * solver (`sudokuChains`, `chainSudokuFormatProblems`, shared with the API's
 * semanticChecks[53]; Android's ChainSudokuAuthoring ports them). This file adds the
 * board's conflicts, the editor's chain sizes and the gap-grid geometry of the links.
 */
import { chainSudokuFormatProblems, sudokuChains, CHAIN_STYLES, CHAIN_STYLE_NAMES } from "@puzzle/solver";
import type { ChainLinkDir } from "@puzzle/solver";
import { ChainSudokuCanon } from "../types/canon";
import { GAP, GAP_CELL, PITCH, cellX, cellY, cellCx, cellCy } from "./gapGrid";

export { chainSudokuFormatProblems, sudokuChains, CHAIN_STYLES, CHAIN_STYLE_NAMES };
export type { ChainLinkDir };

export const CHAIN_MIN_SIZE = 4;
export const CHAIN_MAX_SIZE = 9;
export const LINK_DIRS: ChainLinkDir[] = ["h", "v", "dr", "dl"];

/**
 * Cells ("col,row") repeating a digit in a row, column or chain. Every chain counts, even
 * on a board with format problems, so the editor's repeated givens show there too.
 */
export function chainSudokuConflicts(grid: number[][], canon: ChainSudokuCanon): Set<string> {
  const n = canon.hints.length;
  const units: number[][] = [];
  for (let r = 0; r < n; r++) units.push(Array.from({ length: n }, (_, c) => r * n + c));
  for (let c = 0; c < n; c++) units.push(Array.from({ length: n }, (_, r) => r * n + c));
  for (const chain of sudokuChains(canon)) units.push(chain.cells);
  const cells = new Set<string>();
  for (const unit of units) {
    const seen = new Map<number, number[]>();
    for (const id of unit) {
      const v = grid[Math.floor(id / n)]?.[id % n] ?? 0;
      if (!v) continue;
      seen.set(v, [...(seen.get(v) ?? []), id]);
    }
    for (const ids of seen.values()) {
      if (ids.length > 1) for (const id of ids) cells.add(`${id % n},${Math.floor(id / n)}`);
    }
  }
  return cells;
}

/** Givens that repeat a digit in a row, column or chain: likely misreads (a warning). */
export function chainRepeatedGivens(canon: ChainSudokuCanon): Set<string> {
  return chainSudokuConflicts(canon.hints, canon);
}

/** Size of the (first) chain holding each cell, `[row][col]`; 0 for a cell in no chain. */
export function chainSizes(canon: ChainSudokuCanon): number[][] {
  const n = canon.hints.length;
  const sizes = Array.from({ length: n }, () => Array<number>(n).fill(0));
  for (const chain of sudokuChains(canon)) {
    for (const id of chain.cells) {
      const [r, c] = [Math.floor(id / n), id % n];
      if (sizes[r][c] === 0) sizes[r][c] = chain.cells.length;
    }
  }
  return sizes;
}

/** The link segment of a slot on the gap grid: from one square's edge or corner to the other's. */
export function linkSegment(dir: ChainLinkDir, r: number, c: number): { x1: number; y1: number; x2: number; y2: number } {
  switch (dir) {
    case "h":
      return { x1: cellX(c) + GAP_CELL, y1: cellCy(r), x2: cellX(c + 1), y2: cellCy(r) };
    case "v":
      return { x1: cellCx(c), y1: cellY(r) + GAP_CELL, x2: cellCx(c), y2: cellY(r + 1) };
    case "dr":
      return { x1: cellX(c) + GAP_CELL, y1: cellY(r) + GAP_CELL, x2: cellX(c + 1), y2: cellY(r + 1) };
    case "dl":
      return { x1: cellX(c + 1), y1: cellY(r) + GAP_CELL, x2: cellX(c) + GAP_CELL, y2: cellY(r + 1) };
  }
}

/** What a point (board coordinates, origin at the first square) hits on an N x N board. */
export type ChainBoardHit =
  | { kind: "cell"; row: number; col: number }
  | { kind: "link"; dir: ChainLinkDir; r: number; c: number }
  | null;

/**
 * The editor's click target: a square, a side gap (its one link) or a corner gap (the
 * diagonal the point is nearer). Outside the board, null.
 */
export function chainBoardHit(x: number, y: number, n: number): ChainBoardHit {
  const col = Math.floor(x / PITCH);
  const row = Math.floor(y / PITCH);
  if (col < 0 || row < 0 || col >= n || row >= n) return null;
  const fx = x - col * PITCH;
  const fy = y - row * PITCH;
  const inX = fx < GAP_CELL;
  const inY = fy < GAP_CELL;
  if (inX && inY) return { kind: "cell", row, col };
  if (!inX && inY) return col < n - 1 ? { kind: "link", dir: "h", r: row, c: col } : null;
  if (inX && !inY) return row < n - 1 ? { kind: "link", dir: "v", r: row, c: col } : null;
  if (col >= n - 1 || row >= n - 1) return null;
  const dx = fx - GAP_CELL - GAP / 2;
  const dy = fy - GAP_CELL - GAP / 2;
  return { kind: "link", dir: Math.abs(dx - dy) <= Math.abs(dx + dy) ? "dr" : "dl", r: row, c: col };
}
