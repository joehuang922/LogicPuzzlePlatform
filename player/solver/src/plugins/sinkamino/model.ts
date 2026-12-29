import { Branch, ConstraintModel } from "../../types";

/** Canonical Sinkamino, mirroring the frontend `SinkaminoCanon`. */
export interface SinkaminoCanon {
  /** rows x cols: 0 white, 1 black, 2 a given square. */
  cells: number[][];
  /** Trails of [row, col] cells from tail to head. */
  arrows: number[][][];
}

/** The answer shape (SinkaminoAnswer): 1 = placed square; givens and black cells are 0. */
export interface SinkaminoSolution {
  states: number[][];
}

const BLACK = 1;
const GIVEN = 2;

/** The board flattened to cell ids (row * cols + col). */
export interface Board {
  cols: number;
  /** Cell -> 0 white, 1 black, 2 given. */
  kind: number[];
  /** Cell -> its orthogonal neighbours that aren't black. */
  near: number[][];
  trails: number[][];
  /** Cell -> how many times trails pass it. An island can't sit where two do. */
  passes: number[];
}

/** Null when a trail is malformed (the API refuses those) or there is none to cross. */
export function readBoard(canon: SinkaminoCanon): Board | null {
  const rows = canon.cells.length;
  const cols = canon.cells[0]?.length ?? 0;
  const kind = canon.cells.flat();
  const near = kind.map((_, x) => {
    const c = x % cols;
    const all = [x - cols, x + cols, c > 0 ? x - 1 : -1, c < cols - 1 ? x + 1 : -1];
    return all.filter((y) => y >= 0 && y < rows * cols && kind[y] !== BLACK);
  });
  const passes = kind.map(() => 0);
  const trails: number[][] = [];
  for (const arrow of canon.arrows) {
    const trail: number[] = [];
    for (const [r, c] of arrow) {
      const x = r * cols + c;
      if (r < 0 || c < 0 || r >= rows || c >= cols || kind[x] === BLACK) return null;
      if (trail.length > 0 && !near[x].includes(trail[trail.length - 1])) return null;
      trail.push(x);
      passes[x]++;
    }
    if (trail.length < 2) return null;
    trails.push(trail);
  }
  return trails.length > 0 ? { cols, kind, near, trails, passes } : null;
}

/** Is `next` the shape of `prev`, in the same orientation, plus one square? */
function evolves(prev: number[], next: number[], cols: number): boolean {
  if (next.length !== prev.length + 1) return false;
  // Cells as (row, col) packed so that shifting a cell is adding a number.
  const pack = (x: number) => Math.floor(x / cols) * 4 * cols + (x % cols);
  const target = new Set(next.map(pack));
  const from = prev.map(pack);
  return next.some((x) => {
    const shift = pack(x) - from[0];
    return from.every((y) => target.has(y + shift));
  });
}

/** Do these squares (givens included) solve the board? */
export function isAnswer(board: Board, square: (x: number) => boolean): boolean {
  const { near, trails, passes, kind, cols } = board;
  const islandOf = new Int32Array(kind.length).fill(-1);
  const islands: number[][] = [];
  for (let start = 0; start < kind.length; start++) {
    if (!square(start) || islandOf[start] >= 0) continue;
    const cells = [start];
    islandOf[start] = islands.length;
    for (let i = 0; i < cells.length; i++) {
      for (const y of near[cells[i]]) {
        if (!square(y) || islandOf[y] >= 0) continue;
        islandOf[y] = islands.length;
        cells.push(y);
      }
    }
    if (cells.reduce((n, x) => n + passes[x], 0) !== 1) return false;
    islands.push(cells);
  }
  return trails.every((trail) => {
    const crossed = trail.filter((x) => square(x)).map((x) => islands[islandOf[x]]);
    return crossed.length >= 2 && crossed.every((next, i) => i === 0 || evolves(crossed[i - 1], next, cols));
  });
}

/**
 * The rules as a plain model for the generic drivers: one white cell after another, square
 * or not, checked once all are set. Only good for tiny boards; the gate uses `sat.ts`.
 */
export class SinkaminoModel implements ConstraintModel<SinkaminoSolution> {
  private constructor(
    private readonly board: Board | null,
    private readonly open: number[],
    private readonly squares: ReadonlySet<number>,
    private readonly set: number,
  ) {}

  static fromCanon(canon: SinkaminoCanon): SinkaminoModel {
    const board = readBoard(canon);
    const cells = (of: number) => (board ? board.kind.flatMap((k, x) => (k === of ? [x] : [])) : []);
    return new SinkaminoModel(board, cells(0), new Set(cells(GIVEN)), 0);
  }

  isDead(): boolean {
    return !this.board || (this.set === this.open.length && !this.isSolved());
  }

  isSolved(): boolean {
    return !!this.board && this.set === this.open.length && isAnswer(this.board, (x) => this.squares.has(x));
  }

  selectBranch(): Branch | null {
    return this.set < this.open.length ? { id: this.set, candidates: [1, 0] } : null;
  }

  assign(id: number, value: number): SinkaminoModel {
    const squares = value ? new Set([...this.squares, this.open[id]]) : this.squares;
    return new SinkaminoModel(this.board, this.open, squares, id + 1);
  }

  solution(): SinkaminoSolution {
    return toStates(this.board!, (x) => this.squares.has(x));
  }
}

export function toStates({ kind, cols }: Board, square: (x: number) => boolean): SinkaminoSolution {
  const states: number[][] = [];
  for (let x = 0; x < kind.length; x += cols) {
    states.push(Array.from({ length: cols }, (_, c) => (kind[x + c] === 0 && square(x + c) ? 1 : 0)));
  }
  return { states };
}
