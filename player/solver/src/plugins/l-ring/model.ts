import { Branch, ConstraintModel } from "../../types";

/** Canonical L-Ring: 0 empty, 1-4 an arrow pointing up / right / down / left. */
export interface LRingCanon {
  cells: number[][];
}

/** The answer shape (LRingAnswer): 1 = a segment between neighbouring cells. */
export interface LRingSolution {
  edges: { h: number[][]; v: number[][] };
}

/** Up, right, down, left: the arrow codes less one. */
const DIRS = [0, 1, 2, 3];

/** The board flattened to cell ids (row * cols + col) and segment ids. */
export interface Board {
  rows: number;
  cols: number;
  /** Cell -> the direction of its arrow, or -1. */
  arrow: number[];
  /** Segment -> the two cells it joins, the upper or left one first. */
  segments: [number, number][];
  /** Cell -> per direction, the segments met walking straight to the border. */
  rays: number[][][];
  /** Perfect L-Ring: a turn without an arrow may not have arms that differ by one. */
  perfect: boolean;
}

export function readBoard({ cells }: LRingCanon, perfect = false): Board {
  const rows = cells.length;
  const cols = cells[0]?.length ?? 0;
  const segments: [number, number][] = [];
  const right: number[] = [];
  const down: number[] = [];
  for (let x = 0; x < rows * cols; x++) {
    right.push(x % cols < cols - 1 ? segments.push([x, x + 1]) - 1 : -1);
    down.push(x + cols < rows * cols ? segments.push([x, x + cols]) - 1 : -1);
  }
  const step = [-cols, 1, cols, -1];
  /** The segment leaving x in direction d, or -1 at the border. */
  const leaving = (x: number, d: number) => {
    if (d === 1) return right[x];
    if (d === 2) return down[x];
    if (d === 0) return x >= cols ? down[x - cols] : -1;
    return x % cols > 0 ? right[x - 1] : -1;
  };
  const rays = right.map((_, x) =>
    DIRS.map((d) => {
      const ray: number[] = [];
      for (let y = x; leaving(y, d) >= 0; y += step[d]) ray.push(leaving(y, d));
      return ray;
    }),
  );
  return { rows, cols, arrow: cells.flat().map((v) => v - 1), segments, rays, perfect };
}

export interface Loop {
  cells: number[];
  segments: number[];
}

/** The loops these segments draw. Every cell must have none of them or two. */
export function loopsOf({ rays, segments }: Board, on: (s: number) => boolean): Loop[] {
  const seen = new Set<number>();
  const loops: Loop[] = [];
  segments.forEach((ends, first) => {
    if (!on(first) || seen.has(first)) return;
    const loop: Loop = { cells: [], segments: [] };
    let x = ends[0];
    for (let s: number | undefined = first; s !== undefined; ) {
      seen.add(s);
      loop.cells.push(x);
      loop.segments.push(s);
      const [a, b] = segments[s];
      x = x === a ? b : a;
      s = rays[x].map((ray) => ray[0]).find((t) => t !== undefined && on(t) && !seen.has(t));
    }
    loops.push(loop);
  });
  return loops;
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

export function toEdges({ rows, cols, segments }: Board, on: (s: number) => boolean): LRingSolution {
  const h = Array.from({ length: rows }, () => new Array<number>(cols - 1).fill(0));
  const v = Array.from({ length: rows - 1 }, () => new Array<number>(cols).fill(0));
  segments.forEach(([a, b], s) => {
    if (on(s)) (b === a + 1 ? h : v)[Math.floor(a / cols)][a % cols] = 1;
  });
  return { edges: { h, v } };
}

/**
 * The rules as a plain model for the generic drivers: one segment after another, drawn or
 * not, dropping out when a cell ends up with one or three. Only good for small boards; the
 * gate uses `sat.ts`.
 */
export class LRingModel implements ConstraintModel<LRingSolution> {
  private constructor(
    private readonly board: Board,
    private readonly drawn: ReadonlySet<number>,
    private readonly set: number,
    private readonly dead: boolean,
  ) {}

  static fromCanon(canon: LRingCanon, perfect = false): LRingModel {
    return new LRingModel(readBoard(canon, perfect), new Set(), 0, false);
  }

  isDead(): boolean {
    return this.dead || (this.set === this.board.segments.length && !this.isSolved());
  }

  isSolved(): boolean {
    return !this.dead && this.set === this.board.segments.length && isAnswer(this.board, (s) => this.drawn.has(s));
  }

  selectBranch(): Branch | null {
    return this.set < this.board.segments.length ? { id: this.set, candidates: [1, 0] } : null;
  }

  assign(id: number, value: number): LRingModel {
    const { rays, segments } = this.board;
    const drawn = value ? new Set([...this.drawn, id]) : this.drawn;
    // Segments go by their first cell, so the cells before the next one's are decided.
    let dead = false;
    for (let x = segments[id][0]; x < (segments[id + 1]?.[0] ?? rays.length); x++) {
      const n = rays[x].filter((ray) => drawn.has(ray[0])).length;
      if (n !== 0 && n !== 2) dead = true;
    }
    return new LRingModel(this.board, drawn, id + 1, dead);
  }

  solution(): LRingSolution {
    return toEdges(this.board, (s) => this.drawn.has(s));
  }
}
