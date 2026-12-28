import { DIRS, Segments, SegmentModel, loopsOf, segmentsOf } from "../loop/segments";

/** Canonical L-Ring: 0 empty, 1-4 an arrow pointing up / right / down / left. */
export interface LRingCanon {
  cells: number[][];
}

export interface Board extends Segments {
  /** Cell -> the direction of its arrow, or -1. */
  arrow: number[];
  /** Perfect L-Ring: a turn without an arrow may not have arms that differ by one. */
  perfect: boolean;
}

export function readBoard({ cells }: LRingCanon, perfect = false): Board {
  return { ...segmentsOf(cells.length, cells[0]?.length ?? 0), arrow: cells.flat().map((v) => v - 1), perfect };
}

/** Do these segments solve the board? */
export function isAnswer(board: Board, on: (s: number) => boolean): boolean {
  const { rays, arrow, perfect } = board;
  for (let x = 0; x < rays.length; x++) {
    // How far the line runs straight from x each way. In a loop it always ends in a turn.
    const arms = rays[x].map((ray) => {
      const end = ray.findIndex((s) => !on(s));
      return end < 0 ? ray.length : end;
    });
    const used = DIRS.filter((d) => arms[d] > 0);
    if (used.length !== 0 && used.length !== 2) return false;
    const turns = used.length === 2 && (used[1] - used[0]) % 2 === 1;
    if (arrow[x] >= 0) {
      const other = used.find((d) => d !== arrow[x]);
      if (!turns || !used.includes(arrow[x]) || arms[arrow[x]] !== arms[other!] + 1) return false;
    } else if (perfect && turns && Math.abs(arms[used[0]] - arms[used[1]]) === 1) return false;
  }
  return loopsOf(board, on).length === 1;
}

/** The rules as a plain model; the gate uses `sat.ts`. */
export function lRingModel(canon: LRingCanon, perfect = false): SegmentModel<Board> {
  return new SegmentModel(readBoard(canon, perfect), isAnswer);
}
