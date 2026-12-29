import { SearchBudget, SearchBudgetExceeded } from "../../drivers";
import { Branch, ConstraintModel } from "../../types";

/**
 * Canonical Tentai Show representation, mirroring the frontend `TentaishowCanon`: dots in
 * doubled coordinates, where cell (r, c) has its centre at (2r+1, 2c+1), so a dot may sit
 * on a cell, an edge or a corner. Colours don't matter to the rules.
 */
export interface TentaishowCanon {
  width: number;
  height: number;
  dots: { dr: number; dc: number; color?: number }[];
}

/**
 * The answer shape (TentaishowAnswer): the walls between regions. h is (rows-1) x cols,
 * h[r][c] the wall below (r, c); v is rows x (cols-1), v[r][c] the wall right of it.
 */
export interface TentaishowSolution {
  edges: { h: number[][]; v: number[][] };
}

/**
 * Static per-puzzle metadata. The unit is a *claim*: "this cell belongs to that dot's
 * region", listed only where the dot could reach the cell at all.
 */
interface Spec {
  rows: number;
  cols: number;
  dotCount: number;
  claimCount: number;
  /** Claim -> its dot and its cell. */
  dotOf: Int32Array;
  cellOf: Int32Array;
  /** Claim -> the same dot's claim on the cell opposite across the dot (maybe itself). */
  opposite: Int32Array;
  /** Claim * 4 + side -> the same dot's claim on the neighbouring cell, or -1. */
  next: Int32Array;
  /** Dot -> its claims; the first `seedCount[dot]` are the cells the dot touches. */
  claimsOfDot: number[][];
  seedCount: number[];
  /** Cell -> the claims on it. */
  claimsOfCell: number[][];
  deadline?: number;
}

/** The rows (or columns) a doubled coordinate touches: one at a centre, two on a line. */
const touched = (d: number): number[] => (d % 2 === 1 ? [(d - 1) / 2] : [d / 2 - 1, d / 2]);

/** Null when two dots touch one cell or a dot hangs off the board: nothing to solve. */
function buildSpec(canon: TentaishowCanon, budget?: SearchBudget): Spec | null {
  const rows = canon.height;
  const cols = canon.width;
  const seeds: number[][] = [];
  const seedDot = new Int32Array(rows * cols).fill(-1);
  for (const [d, { dr, dc }] of canon.dots.entries()) {
    const cells: number[] = [];
    for (const r of touched(dr)) {
      for (const c of touched(dc)) {
        if (r < 0 || c < 0 || r >= rows || c >= cols || seedDot[r * cols + c] >= 0) return null;
        cells.push(r * cols + c);
      }
    }
    for (const x of cells) seedDot[x] = d;
    seeds.push(cells);
  }

  const dotOf: number[] = [];
  const cellOf: number[] = [];
  const opposite: number[] = [];
  const next: number[] = [];
  const claimsOfDot: number[][] = [];
  const claimsOfCell: number[][] = Array.from({ length: rows * cols }, () => []);
  const claimAt = new Int32Array(rows * cols);
  canon.dots.forEach(({ dr, dc }, d) => {
    // Flood out from the dot over cells whose opposite cell is on the board too, and where
    // neither of the two touches another dot.
    const cells = [...seeds[d]];
    const seen = new Set(cells);
    const free = (x: number) => seedDot[x] < 0 || seedDot[x] === d;
    for (let i = 0; i < cells.length; i++) {
      const r = Math.floor(cells[i] / cols);
      const c = cells[i] % cols;
      for (const [y, x] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
        const [oy, ox] = [dr - y - 1, dc - x - 1];
        if (y < 0 || x < 0 || y >= rows || x >= cols || oy < 0 || ox < 0 || oy >= rows || ox >= cols) continue;
        const cell = y * cols + x;
        if (seen.has(cell) || !free(cell) || !free(oy * cols + ox)) continue;
        seen.add(cell);
        cells.push(cell);
      }
    }
    const first = dotOf.length;
    claimAt.fill(-1);
    cells.forEach((x, i) => (claimAt[x] = first + i));
    claimsOfDot.push(cells.map((_, i) => first + i));
    for (const x of cells) {
      const r = Math.floor(x / cols);
      const c = x % cols;
      claimsOfCell[x].push(dotOf.length);
      dotOf.push(d);
      cellOf.push(x);
      opposite.push(claimAt[(dr - r - 1) * cols + dc - c - 1]);
      next.push(
        r > 0 ? claimAt[x - cols] : -1,
        r < rows - 1 ? claimAt[x + cols] : -1,
        c > 0 ? claimAt[x - 1] : -1,
        c < cols - 1 ? claimAt[x + 1] : -1,
      );
    }
  });
  return {
    rows, cols, dotCount: seeds.length, claimCount: dotOf.length,
    dotOf: Int32Array.from(dotOf), cellOf: Int32Array.from(cellOf),
    opposite: Int32Array.from(opposite), next: Int32Array.from(next),
    claimsOfDot, seedCount: seeds.map((s) => s.length), claimsOfCell, deadline: budget?.deadline,
  };
}

/**
 * Native CSP solver for Tentai Show (puzzle type 20). One variable per cell, its domain the
 * dots whose region it could be in. Propagated to a fixpoint:
 *
 *  - Symmetry: a dot that can't have a cell can't have the opposite one either, and once a
 *    cell is a dot's, so is the opposite cell.
 *  - Reach: a dot only keeps the cells it can get to from its own through cells it may
 *    still have.
 *  - A cell no dot can have is a dead end.
 *
 * With one dot left per cell these make every region connected and symmetric about its one
 * dot, so `isSolved` only needs the counts. Failed-literal probing over every open claim
 * runs at construction and after every search assignment.
 */
export class TentaishowModel implements ConstraintModel<TentaishowSolution> {
  private constructor(
    private readonly spec: Spec | null, // null: a board that can't work, always dead
    private readonly alive: Uint8Array, // per claim
    private readonly count: Int32Array, // per cell: live claims
    private readonly dead: boolean,
  ) {}

  /** Past `budget.deadline`, this and every later `assign` throw SearchBudgetExceeded. */
  static fromCanon(canon: TentaishowCanon, budget?: SearchBudget): TentaishowModel {
    const spec = buildSpec(canon, budget);
    if (!spec) return new TentaishowModel(null, new Uint8Array(0), new Int32Array(0), true);
    const count = Int32Array.from(spec.claimsOfCell, (l) => l.length);
    const model = new TentaishowModel(spec, new Uint8Array(spec.claimCount).fill(1), count, false);
    if (count.includes(0)) return model.toDead();
    const work = new Work(spec, model.alive, model.count);
    count.forEach((n, x) => n === 1 && work.settled.push(x));
    return work.run() ? model.probe() : model.toDead();
  }

  isDead(): boolean {
    return this.dead;
  }

  isSolved(): boolean {
    return !this.dead && this.count.every((n) => n === 1);
  }

  selectBranch(): Branch | null {
    const { count } = this;
    let best = -1;
    for (let x = 0; x < count.length; x++) if (count[x] > 1 && (best < 0 || count[x] < count[best])) best = x;
    if (best < 0) return null;
    return { id: best, candidates: this.spec!.claimsOfCell[best].filter((k) => this.alive[k]) };
  }

  assign(cell: number, claim: number): ConstraintModel<TentaishowSolution> {
    const m = this.choose(cell, claim);
    return m.dead ? m : m.probe();
  }

  solution(): TentaishowSolution {
    const { rows, cols, claimsOfCell, dotOf } = this.spec!;
    const dot = claimsOfCell.map((l) => dotOf[l.find((k) => this.alive[k])!]);
    const wall = (x: number, y: number) => (dot[x] === dot[y] ? 0 : 1);
    return {
      edges: {
        h: Array.from({ length: rows - 1 }, (_, r) => Array.from({ length: cols }, (_, c) => wall(r * cols + c, (r + 1) * cols + c))),
        v: Array.from({ length: rows }, (_, r) => Array.from({ length: cols - 1 }, (_, c) => wall(r * cols + c, r * cols + c + 1))),
      },
    };
  }

  // -- propagation ------------------------------------------------------------

  private toDead(): TentaishowModel {
    return new TentaishowModel(this.spec, this.alive, this.count, true);
  }

  /** A copy with the claims `drop` picks out of `claims` gone, propagated. */
  private after(claims: number[], drop: (k: number) => boolean): TentaishowModel {
    const m = new TentaishowModel(this.spec, Uint8Array.from(this.alive), Int32Array.from(this.count), false);
    const work = new Work(this.spec!, m.alive, m.count);
    for (const k of claims) if (m.alive[k] && drop(k) && !work.kill(k)) return m.toDead();
    return work.run() ? m : m.toDead();
  }

  /** The cell goes to `claim`'s dot. */
  private choose(cell: number, claim: number): TentaishowModel {
    if (!this.alive[claim]) return this.toDead();
    return this.after(this.spec!.claimsOfCell[cell], (k) => k !== claim);
  }

  /** Failed-literal probing over every live claim on an open cell, to a fixpoint. */
  private probe(): TentaishowModel {
    const { claimCount, cellOf, opposite, deadline } = this.spec!;
    let m: TentaishowModel = this;
    // Stop once a whole round over the claims has passed since the last one that failed.
    for (let k = 0, quiet = 0; quiet < claimCount && !m.dead; k = (k + 1) % claimCount, quiet++) {
      // A claim and its opposite stand or fall together: try one of the two.
      if (!m.alive[k] || m.count[cellOf[k]] === 1 || opposite[k] < k) continue;
      if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(0);
      if (!m.choose(cellOf[k], k).dead) continue;
      m = m.after([k], () => true);
      quiet = -1;
    }
    return m;
  }
}

/** Runs the rules over one model's arrays in place. */
class Work {
  /** Cells down to one claim, whose opposite cell must follow. */
  readonly settled: number[] = [];
  /** Dots that lost a claim: their reach may have shrunk. */
  private readonly shrunk = new Set<number>();

  constructor(
    private readonly spec: Spec,
    private readonly alive: Uint8Array,
    private readonly count: Int32Array,
  ) {}

  /** Drop a claim and its opposite. False when that leaves a cell without any. */
  kill(claim: number): boolean {
    const { cellOf, dotOf, opposite } = this.spec;
    for (const k of [claim, opposite[claim]]) {
      if (!this.alive[k]) continue;
      this.alive[k] = 0;
      this.shrunk.add(dotOf[k]);
      const left = --this.count[cellOf[k]];
      if (left === 0) return false;
      if (left === 1) this.settled.push(cellOf[k]);
    }
    return true;
  }

  /** To a fixpoint; false on a contradiction. */
  run(): boolean {
    const { claimsOfCell, cellOf, opposite } = this.spec;
    for (;;) {
      const x = this.settled.pop();
      if (x !== undefined) {
        const own = claimsOfCell[x].find((k) => this.alive[k])!;
        for (const k of claimsOfCell[cellOf[opposite[own]]]) {
          if (this.alive[k] && k !== opposite[own] && !this.kill(k)) return false;
        }
        continue;
      }
      const [d] = this.shrunk;
      if (d === undefined) return true;
      this.shrunk.delete(d);
      if (!this.trim(d)) return false;
    }
  }

  /** Drop the dot's claims it can no longer get to. */
  private trim(d: number): boolean {
    const { claimsOfDot, seedCount, next } = this.spec;
    const claims = claimsOfDot[d];
    const base = claims[0];
    const seen = new Uint8Array(claims.length);
    const stack: number[] = [];
    for (let i = 0; i < seedCount[d]; i++) {
      seen[i] = 1;
      stack.push(base + i);
    }
    while (stack.length > 0) {
      const k = stack.pop()!;
      for (let s = 0; s < 4; s++) {
        const n = next[k * 4 + s];
        if (n < 0 || !this.alive[n] || seen[n - base]) continue;
        seen[n - base] = 1;
        stack.push(n);
      }
    }
    for (const k of claims) if (this.alive[k] && !seen[k - base] && !this.kill(k)) return false;
    // The flood already left out whatever was just dropped.
    this.shrunk.delete(d);
    return true;
  }
}
