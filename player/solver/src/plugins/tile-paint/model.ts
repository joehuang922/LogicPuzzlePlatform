import { Branch, ConstraintModel } from "../../types";

/** A clue cell: right / down numbers, null where the triangle is blank. */
export interface TilePaintClue {
  right: number | null;
  down: number | null;
}

/** Canonical Tile Paint (schemas/canon/tile-paint.json). null = tile cell. */
export interface TilePaintCanon {
  cells: (TilePaintClue | null)[][];
  grids: { h: number[][]; v: number[][] };
}

/** The answer's shape without marks: rows x cols, 1 = shaded, 0 otherwise (clue cells 0). */
export interface TilePaintSolution {
  states: number[][];
}

interface Run {
  target: number;
  /** Tiles the run crosses, with how many of its cells each has in the run. */
  tiles: number[];
  weights: number[];
}

interface Spec {
  rows: number;
  cols: number;
  /** Per cell, its tile, or -1 for a clue cell. */
  tileOf: Int32Array;
  tileCount: number;
  runs: Run[];
  /** Per tile, the runs crossing it. */
  tileRuns: number[][];
}

/**
 * Tiles are the tile cells joined across 0 edges (edges beside clue cells don't join);
 * a clue's run is the line of tile cells after it up to the edge or the next clue cell.
 */
function buildSpec(canon: TilePaintCanon): Spec {
  const rows = canon.cells.length;
  const cols = canon.cells[0]?.length ?? 0;
  const isTile = (r: number, c: number) => canon.cells[r]?.[c] === null;
  const parent = Int32Array.from({ length: rows * cols }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) x = parent[x] = parent[parent[x]];
    return x;
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!isTile(r, c)) continue;
      if (c + 1 < cols && isTile(r, c + 1) && !canon.grids.v[r]?.[c]) parent[find(r * cols + c)] = find(r * cols + c + 1);
      if (r + 1 < rows && isTile(r + 1, c) && !canon.grids.h[r]?.[c]) parent[find(r * cols + c)] = find((r + 1) * cols + c);
    }
  }
  const tileOf = new Int32Array(rows * cols).fill(-1);
  const ids = new Map<number, number>();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!isTile(r, c)) continue;
      const root = find(r * cols + c);
      if (!ids.has(root)) ids.set(root, ids.size);
      tileOf[r * cols + c] = ids.get(root)!;
    }
  }

  const runs: Run[] = [];
  const addRun = (target: number, cells: number[]) => {
    const weight = new Map<number, number>();
    for (const x of cells) weight.set(tileOf[x], (weight.get(tileOf[x]) ?? 0) + 1);
    runs.push({ target, tiles: [...weight.keys()], weights: [...weight.values()] });
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const clue = canon.cells[r][c];
      if (!clue) continue;
      if (clue.right !== null) {
        const cells: number[] = [];
        for (let cc = c + 1; cc < cols && isTile(r, cc); cc++) cells.push(r * cols + cc);
        addRun(clue.right, cells);
      }
      if (clue.down !== null) {
        const cells: number[] = [];
        for (let rr = r + 1; rr < rows && isTile(rr, c); rr++) cells.push(rr * cols + c);
        addRun(clue.down, cells);
      }
    }
  }
  const tileRuns: number[][] = Array.from({ length: ids.size }, () => []);
  runs.forEach((run, i) => run.tiles.forEach((t) => tileRuns[t].push(i)));
  return { rows, cols, tileOf, tileCount: ids.size, runs, tileRuns };
}

const UNKNOWN = -1;

/**
 * Native CSP solver for Tile Paint (puzzle type 40). One boolean per tile (shaded or
 * not). Each clue is a weighted sum: the tiles its run crosses, weighted by their cells
 * in the run, must total the number. Each run is kept exactly consistent (subset sum
 * over its undecided tiles): an undecided tile goes on when the number can't be made
 * without it, off when it can't be made with it; a run that can't be made at all is a
 * dead end. Failed-literal probing runs at construction and after each assignment.
 *
 * A tile no run crosses is free, so a board with one is (rightly) ambiguous.
 */
export class TilePaintModel implements ConstraintModel<TilePaintSolution> {
  private constructor(
    private readonly spec: Spec,
    private readonly state: Int8Array, // per tile: -1 unknown, 0 off, 1 on
    private readonly dead: boolean
  ) {}

  static fromCanon(canon: TilePaintCanon): TilePaintModel {
    const spec = buildSpec(canon);
    const model = new TilePaintModel(spec, new Int8Array(spec.tileCount).fill(UNKNOWN), false);
    return model.propagate(spec.runs.map((_, i) => i)).probe();
  }

  isDead(): boolean {
    return this.dead;
  }

  isSolved(): boolean {
    return !this.dead && this.state.every((s) => s !== UNKNOWN);
  }

  selectBranch(): Branch | null {
    // The undecided tile in the most runs; shaded first.
    let best = -1;
    for (let t = 0; t < this.state.length; t++) {
      if (this.state[t] !== UNKNOWN) continue;
      if (best < 0 || this.spec.tileRuns[t].length > this.spec.tileRuns[best].length) best = t;
    }
    return best < 0 ? null : { id: best, candidates: [1, 0] };
  }

  assign(tile: number, value: number): ConstraintModel<TilePaintSolution> {
    const m = this.set(tile, value);
    return m.dead ? m : m.probe();
  }

  solution(): TilePaintSolution {
    const { rows, cols, tileOf } = this.spec;
    return {
      states: Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
          const t = tileOf[r * cols + c];
          return t >= 0 && this.state[t] === 1 ? 1 : 0;
        })
      ),
    };
  }

  // -- propagation ------------------------------------------------------------

  private set(tile: number, value: number): TilePaintModel {
    if (this.state[tile] !== UNKNOWN) return this.state[tile] === value ? this : this.toDead();
    const state = Int8Array.from(this.state);
    state[tile] = value;
    return new TilePaintModel(this.spec, state, false).propagate(this.spec.tileRuns[tile]);
  }

  private toDead(): TilePaintModel {
    return new TilePaintModel(this.spec, this.state, true);
  }

  /** Make the queued runs consistent to a fixpoint, mutating this model's state. */
  private propagate(queue: number[]): TilePaintModel {
    const { spec, state } = this;
    const queued = new Uint8Array(spec.runs.length);
    const q: number[] = [];
    const push = (i: number) => {
      if (!queued[i]) {
        queued[i] = 1;
        q.push(i);
      }
    };
    queue.forEach(push);
    while (q.length > 0) {
      const i = q.pop()!;
      queued[i] = 0;
      const forced = reviseRun(spec.runs[i], state);
      if (forced === null) return this.toDead();
      for (const [t, v] of forced) {
        state[t] = v;
        spec.tileRuns[t].forEach(push);
      }
    }
    return this;
  }

  /** Failed-literal probing: a value that propagates to a dead end forces the other. */
  private probe(): TilePaintModel {
    if (this.dead) return this;
    let m: TilePaintModel = this;
    for (let changed = true; changed; ) {
      changed = false;
      for (let t = 0; t < m.state.length; t++) {
        if (m.state[t] !== UNKNOWN) continue;
        for (const v of [1, 0]) {
          if (m.set(t, v).dead) {
            m = m.set(t, 1 - v);
            if (m.dead) return m;
            changed = true;
            break;
          }
        }
      }
    }
    return m;
  }
}

/**
 * Exact consistency of one run: the undecided tiles that every / no way of making the
 * number uses, as [tile, value] pairs, or null when the number can't be made. Subset
 * sums from both ends (prefix and suffix reachability), so each tile is checked against
 * the others in O(tiles x target).
 */
function reviseRun(run: Run, state: Int8Array): [number, number][] | null {
  let need = run.target;
  const open: number[] = [];
  const w: number[] = [];
  run.tiles.forEach((t, k) => {
    if (state[t] === 1) need -= run.weights[k];
    else if (state[t] === UNKNOWN) {
      open.push(t);
      w.push(run.weights[k]);
    }
  });
  if (need < 0) return null;
  const n = open.length;
  if (n === 0) return need === 0 ? [] : null;
  // pre[k][s]: sum s reachable with open[0..k-1]; suf[k][s]: with open[k..n-1].
  const span = need + 1;
  const pre = new Uint8Array((n + 1) * span);
  const suf = new Uint8Array((n + 1) * span);
  pre[0] = 1;
  for (let k = 0; k < n; k++) {
    for (let s = 0; s <= need; s++) {
      if (!pre[k * span + s]) continue;
      pre[(k + 1) * span + s] = 1;
      if (s + w[k] <= need) pre[(k + 1) * span + s + w[k]] = 1;
    }
  }
  if (!pre[n * span + need]) return null;
  suf[n * span] = 1;
  for (let k = n - 1; k >= 0; k--) {
    for (let s = 0; s <= need; s++) {
      if (!suf[(k + 1) * span + s]) continue;
      suf[k * span + s] = 1;
      if (s + w[k] <= need) suf[k * span + s + w[k]] = 1;
    }
  }
  // Can the others (open minus k) make `x`?
  const othersMake = (k: number, x: number) => {
    if (x < 0) return false;
    for (let s = 0; s <= x; s++) if (pre[k * span + s] && suf[(k + 1) * span + x - s]) return true;
    return false;
  };
  const forced: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const canOn = othersMake(k, need - w[k]);
    const canOff = othersMake(k, need);
    if (!canOn && !canOff) return null;
    if (!canOn) forced.push([open[k], 0]);
    else if (!canOff) forced.push([open[k], 1]);
  }
  return forced;
}
