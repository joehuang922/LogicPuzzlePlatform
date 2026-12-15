import { CellValues } from "../../types";
import { SUDOKU_GEOMETRY } from "../sudoku/board";
import { Geometry, UnitBoard, withCages } from "../sudoku/units";
import { zigzagRooms } from "../zigzag-sudoku/board";

/**
 * Canonical framed sudoku (schemas/canon/framed-sudoku.json): a standard 9x9 sudoku with
 * cages (frames) whose digits add up to their sum. edges.h[r][c] = 1 is a cage wall
 * between (r,c) and (r+1,c); edges.v[r][c] = 1 between (r,c) and (r,c+1). sums[r][c] is
 * a cage's sum on its first cell in reading order (0 elsewhere). Unlike killer sudoku,
 * digits may repeat in a cage where its cells share no row, column or box.
 */
export interface FramedSudokuCanon {
  hints: number[][];
  sums: number[][];
  edges: { h: number[][]; v: number[][] };
}

const N = 9;

/**
 * Cage id of every cell (9x9, `[row][col]`): cells joined across edges without a wall,
 * numbered in reading order of each cage's first cell (the walls work as zigzag rooms).
 */
export function framedCages(edges: { h: number[][]; v: number[][] }): number[][] {
  return zigzagRooms(edges);
}

/**
 * Each cage's cells (ascending ids, row * 9 + col) and its sum: the sum on its first
 * cell, or, mid-edit, the first sum found in it (0 when it has none: such a cage adds
 * nothing to the solver; the editors flag it).
 */
export function framedCageList(canon: Pick<FramedSudokuCanon, "sums" | "edges">): { cells: number[]; sum: number }[] {
  const cage = framedCages(canon.edges);
  const list: { cells: number[]; sum: number }[] = [];
  for (let id = 0; id < N * N; id++) {
    const r = Math.floor(id / N);
    const c = id % N;
    const k = cage[r][c];
    const entry = (list[k] ??= { cells: [], sum: 0 });
    entry.cells.push(id);
    const s = canon.sums[r]?.[c] ?? 0;
    if (s > 0 && entry.sum === 0) entry.sum = s;
  }
  return list;
}

/** The standard 9x9 geometry with the canon's summed cages. */
export function framedGeometry(canon: Pick<FramedSudokuCanon, "sums" | "edges">): Geometry {
  return withCages(
    SUDOKU_GEOMETRY,
    framedCageList(canon).filter((cage) => cage.sum > 0)
  );
}

/** Givens win; otherwise the player's entry keyed "col,row". Pencil marks are ignored. */
export function buildFramedBoard(canon: FramedSudokuCanon, entered: CellValues): UnitBoard {
  const geo = framedGeometry(canon);
  const values = Array.from({ length: N * N }, (_, id) => {
    const r = Math.floor(id / N);
    const c = id % N;
    const hint = canon.hints[r]?.[c] ?? 0;
    const v = hint !== 0 ? hint : entered[`${c},${r}`] ?? 0;
    return v >= 1 && v <= N ? v : 0;
  });
  return UnitBoard.build(geo, values);
}
