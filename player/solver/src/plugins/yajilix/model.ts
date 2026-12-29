import { Segments, SegmentModel, loopsOf, segmentsOf } from "../loop/segments";

/** What the loop does in a cell: turns, goes straight through, or stays out. */
export type Kind = "L" | "I" | "X";
export const KINDS: Kind[] = ["L", "I", "X"];

/** Canonical Yajilix; Majority Yajilix's clues are the same without `num`. */
export interface YajilixCanon {
  cells: ({ kind: Kind; dir: "up" | "down" | "left" | "right"; num?: number } | null)[][];
}

export interface Clue {
  kind: Kind;
  /** How many of its cells are of that kind; undefined: more than of either other kind. */
  num?: number;
  /** The empty cells from the clue to the border along its arrow. */
  line: number[];
}

export interface Board extends Segments {
  /** Cell -> does it hold a clue? The loop can't enter those. */
  blocked: boolean[];
  clues: Clue[];
}

export function readBoard({ cells }: YajilixCanon): Board {
  const [rows, cols] = [cells.length, cells[0]?.length ?? 0];
  const step = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
  const clues = cells.flatMap((row, r) =>
    row.flatMap((clue, c) => {
      if (!clue) return [];
      const line: number[] = [];
      const [dr, dc] = step[clue.dir];
      for (let y = r + dr, x = c + dc; cells[y]?.[x] !== undefined; y += dr, x += dc) {
        if (cells[y][x] === null) line.push(y * cols + x);
      }
      return [{ kind: clue.kind, num: clue.num, line }];
    }),
  );
  return { ...segmentsOf(rows, cols), blocked: cells.flat().map((clue) => clue !== null), clues };
}

/** Do these segments solve the board? */
export function isAnswer(board: Board, on: (s: number) => boolean): boolean {
  const { rays, blocked, clues } = board;
  const kind: Kind[] = [];
  for (let x = 0; x < rays.length; x++) {
    const used = [0, 1, 2, 3].filter((d) => rays[x][d].length > 0 && on(rays[x][d][0]));
    if (used.length !== 0 && (used.length !== 2 || blocked[x])) return false;
    kind.push(used.length === 0 ? "X" : used[1] - used[0] === 2 ? "I" : "L");
  }
  const met = clues.every((clue) => {
    const count = (k: Kind) => clue.line.filter((x) => kind[x] === k).length;
    if (clue.num !== undefined) return count(clue.kind) === clue.num;
    return KINDS.every((k) => k === clue.kind || count(k) < count(clue.kind));
  });
  return met && loopsOf(board, on).length === 1;
}

/** The rules as a plain model; the gate uses `sat.ts`. */
export function yajilixModel(canon: YajilixCanon): SegmentModel<Board> {
  return new SegmentModel(readBoard(canon), isAnswer);
}
