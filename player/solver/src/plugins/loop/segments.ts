import { Branch, ConstraintModel } from "../../types";

/**
 * Shared by the loop puzzles solved with SAT (L-Ring, Yajilix): the segments between
 * neighbouring cell centres, the loops a set of them draws, and a plain model for the
 * generic drivers. (`lattice.ts` serves the models that propagate natively.)
 */

/** Up, right, down, left. */
export const DIRS = [0, 1, 2, 3];

/** The answer shape these types share: 1 = a segment right of / below the cell. */
export interface LoopSolution {
  edges: { h: number[][]; v: number[][] };
}

/** Cells are ids, row * cols + col. */
export interface Segments {
  rows: number;
  cols: number;
  /** Segment -> the two cells it joins, the upper or left one first; ordered by that one. */
  segments: [number, number][];
  /** Cell -> per direction, the segments met walking straight to the border. */
  rays: number[][][];
}

export function segmentsOf(rows: number, cols: number): Segments {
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
  return { rows, cols, segments, rays };
}

export interface Loop {
  cells: number[];
  segments: number[];
}

/** The loops these segments draw. Every cell must have none of them or two. */
export function loopsOf({ rays, segments }: Segments, on: (s: number) => boolean): Loop[] {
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

/** The clauses that give a cell none or two of the segments touching it. */
export function noneOrTwo(clause: (...lits: number[]) => void, touching: number[]): void {
  for (const q of touching) clause(q ^ 1, ...touching.filter((r) => r !== q));
  touching.forEach((q, i) =>
    touching.slice(0, i).forEach((r, j) => touching.slice(0, j).forEach((t) => clause(q ^ 1, r ^ 1, t ^ 1))),
  );
}

export function toEdges({ rows, cols, segments }: Segments, on: (s: number) => boolean): LoopSolution {
  const h = Array.from({ length: rows }, () => new Array<number>(cols - 1).fill(0));
  const v = Array.from({ length: rows - 1 }, () => new Array<number>(cols).fill(0));
  segments.forEach(([a, b], s) => {
    if (on(s)) (b === a + 1 ? h : v)[Math.floor(a / cols)][a % cols] = 1;
  });
  return { edges: { h, v } };
}

/**
 * A loop puzzle as a plain model for the generic drivers: one segment after another, drawn
 * or not, dropping out when a cell ends up with one or three, and `isAnswer` asked at the
 * end. Only good for small boards; the gates use SAT.
 */
export class SegmentModel<Board extends Segments> implements ConstraintModel<LoopSolution> {
  constructor(
    private readonly board: Board,
    private readonly isAnswer: (board: Board, on: (s: number) => boolean) => boolean,
    private readonly drawn: ReadonlySet<number> = new Set(),
    private readonly set = 0,
    private readonly dead = false,
  ) {}

  isDead(): boolean {
    return this.dead || (this.set === this.board.segments.length && !this.isSolved());
  }

  isSolved(): boolean {
    return !this.dead && this.set === this.board.segments.length && this.isAnswer(this.board, (s) => this.drawn.has(s));
  }

  selectBranch(): Branch | null {
    return this.set < this.board.segments.length ? { id: this.set, candidates: [1, 0] } : null;
  }

  assign(id: number, value: number): SegmentModel<Board> {
    const { rays, segments } = this.board;
    const drawn = value ? new Set([...this.drawn, id]) : this.drawn;
    // Segments go by their first cell, so the cells before the next one's are decided.
    let dead = false;
    for (let x = segments[id][0]; x < (segments[id + 1]?.[0] ?? rays.length); x++) {
      const n = rays[x].filter((ray) => drawn.has(ray[0])).length;
      if (n !== 0 && n !== 2) dead = true;
    }
    return new SegmentModel(this.board, this.isAnswer, drawn, id + 1, dead);
  }

  solution(): LoopSolution {
    return toEdges(this.board, (s) => this.drawn.has(s));
  }
}
