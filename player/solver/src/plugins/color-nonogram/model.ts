import { Branch, ConstraintModel } from "../../types";

/** One run of a clue: `count` consecutive cells of palette color `color` (1-based). */
export interface ColorRun {
  count: number;
  color: number;
}

/** Canonical Color Nonogram (docs/color-nonogram); an empty line's clue is `[]`. */
export interface ColorNonogramCanon {
  palette: string[];
  rowClues: ColorRun[][];
  colClues: ColorRun[][];
}

// A cell's domain is a bitmask of the values it can still take: bit 0 = empty, bit c =
// palette color c. A cell is settled once a single bit is left.
export const EMPTY_BIT = 1;

export const isSettled = (mask: number) => mask !== 0 && (mask & (mask - 1)) === 0;
/** The value (0 = empty, c = color) of a settled mask. */
export const valueOf = (mask: number) => 31 - Math.clz32(mask);

/**
 * Static per-puzzle metadata, shared by every model of one puzzle. Lines are indexed
 * 0..rows-1 for rows, then rows..rows+cols-1 for columns; `lineCells[l]` lists the cell
 * ids (r * cols + c) of line l in clue order, `runs[l]` its clue.
 */
export interface Spec {
  rows: number;
  cols: number;
  /** Every value: empty and all palette colors. */
  full: number;
  lineCells: number[][];
  runs: ColorRun[][];
}

export function buildSpec(canon: ColorNonogramCanon): Spec {
  const rows = canon.rowClues.length;
  const cols = canon.colClues.length;
  return {
    rows,
    cols,
    full: (1 << (canon.palette.length + 1)) - 1,
    lineCells: [
      ...canon.rowClues.map((_, r) => Array.from({ length: cols }, (_, c) => r * cols + c)),
      ...canon.colClues.map((_, c) => Array.from({ length: rows }, (_, r) => r * cols + c)),
    ],
    runs: [...canon.rowClues, ...canon.colClues],
  };
}

export interface LineResult {
  /** Per cell, the values it takes in some arrangement that agrees with the known cells. */
  masks: number[];
  /** Per run, the first and last cell it can start at in such an arrangement. */
  starts: { min: number; max: number }[];
}

/**
 * The line solver: exact consistency for one line. Keeps, per cell, the values it has in
 * at least one arrangement of the runs that fits the given masks. Null when none fits.
 *
 * Dynamic programming over states (run j, position i) = "runs 0..j-1 are placed and run j
 * may start at i". Placing a run consumes its cells, plus one separator when the next run
 * has the same color: runs of different colors may touch.
 */
export function analyzeLine(cells: ArrayLike<number>, runs: ColorRun[]): LineResult | null {
  const n = cells.length;
  const k = runs.length;
  const W = n + 1;

  // blocked[color][i] = cells among 0..i-1 that can't be that color.
  const blocked: (Int32Array | undefined)[] = [];
  for (const { color } of runs) {
    if (blocked[color]) continue;
    const acc = new Int32Array(W);
    for (let i = 0; i < n; i++) acc[i + 1] = acc[i] + (cells[i] & (1 << color) ? 0 : 1);
    blocked[color] = acc;
  }
  const separated = runs.map((run, j) => j + 1 < k && runs[j + 1].color === run.color);
  /** The position after run j placed at i (and its separator), or -1 when it doesn't fit. */
  const place = (j: number, i: number): number => {
    const end = i + runs[j].count;
    if (end > n) return -1;
    const acc = blocked[runs[j].color]!;
    if (acc[end] !== acc[i]) return -1;
    if (!separated[j]) return end;
    return end < n && cells[end] & EMPTY_BIT ? end + 1 : -1;
  };

  // feasible[j * W + i]: cells i..n-1 can hold runs j..k-1.
  const feasible = new Uint8Array((k + 1) * W);
  feasible[k * W + n] = 1;
  for (let j = k; j >= 0; j--) {
    for (let i = n; i >= 0; i--) {
      const at = j * W + i;
      if (i < n && cells[i] & EMPTY_BIT && feasible[at + 1]) feasible[at] = 1;
      else if (j < k) {
        const next = place(j, i);
        if (next >= 0 && feasible[(j + 1) * W + next]) feasible[at] = 1;
      }
    }
  }
  if (!feasible[0]) return null;

  // Forward over the states reachable from (0, 0), marking what each transition fills.
  const masks = new Array<number>(n).fill(0);
  const starts = runs.map(() => ({ min: -1, max: -1 }));
  const reach = new Uint8Array((k + 1) * W);
  reach[0] = 1;
  for (let j = 0; j <= k; j++) {
    let covered = 0; // cells before this one already carry run j's color bit
    for (let i = 0; i <= n; i++) {
      const at = j * W + i;
      if (!reach[at]) continue;
      if (i < n && cells[i] & EMPTY_BIT && feasible[at + 1]) {
        masks[i] |= EMPTY_BIT;
        reach[at + 1] = 1;
      }
      if (j === k) continue;
      const next = place(j, i);
      if (next < 0 || !feasible[(j + 1) * W + next]) continue;
      if (starts[j].min < 0) starts[j].min = i;
      starts[j].max = i;
      const end = i + runs[j].count;
      for (let x = Math.max(i, covered); x < end; x++) masks[x] |= 1 << runs[j].color;
      covered = end;
      if (separated[j]) masks[end] |= EMPTY_BIT;
      reach[(j + 1) * W + next] = 1;
    }
  }
  return { masks, starts };
}

/**
 * Run the line solver over the queued lines to a fixed point, in place. A narrowed cell
 * re-queues its crossing line. Returns false on contradiction.
 */
export function propagate(state: Uint16Array, spec: Spec, queue: number[]): boolean {
  const { rows, cols, lineCells, runs } = spec;
  const queued = new Uint8Array(rows + cols);
  for (const l of queue) queued[l] = 1;
  while (queue.length > 0) {
    const l = queue.pop()!;
    queued[l] = 0;
    const ids = lineCells[l];
    const solved = analyzeLine(
      ids.map((id) => state[id]),
      runs[l]
    );
    if (!solved) return false;
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      if (solved.masks[i] === state[id]) continue;
      state[id] = solved.masks[i];
      const cross = l < rows ? rows + (id % cols) : Math.floor(id / cols);
      if (!queued[cross]) {
        queued[cross] = 1;
        queue.push(cross);
      }
    }
  }
  return true;
}

export const allLines = (spec: Spec) => Array.from({ length: spec.rows + spec.cols }, (_, l) => l);
export const crossingLines = (spec: Spec, id: number) => [Math.floor(id / spec.cols), spec.rows + (id % spec.cols)];

/** `state` with cell `id` set to `value` and propagated, or null on contradiction. */
export function trial(state: Uint16Array, spec: Spec, id: number, value: number): Uint16Array | null {
  const t = state.slice();
  t[id] = 1 << value;
  return propagate(t, spec, crossingLines(spec, id)) ? t : null;
}

/** The values left in a mask, colors before empty. */
export function valuesIn(mask: number): number[] {
  const out: number[] = [];
  for (let v = 1; mask >> v; v++) if (mask & (1 << v)) out.push(v);
  if (mask & EMPTY_BIT) out.push(0);
  return out;
}

/**
 * Probing (one-cell lookahead), in place, once propagation has settled: try each value of
 * each unsettled cell. A value that contradicts is struck; every other cell keeps only
 * what some surviving trial leaves it. Sweeps repeat until one changes nothing. `scores`
 * receives, per unsettled cell, how many cells its weakest trial settled (for branching).
 */
function probe(state: Uint16Array, spec: Spec, scores: Int32Array): boolean {
  let changed = true;
  while (changed) {
    changed = false;
    for (let id = 0; id < state.length; id++) {
      if (isSettled(state[id])) continue;
      const union = new Uint16Array(state.length);
      let weakest = Infinity;
      for (const v of valuesIn(state[id])) {
        const t = trial(state, spec, id, v);
        if (!t) continue;
        let settled = 0;
        for (let i = 0; i < t.length; i++) {
          union[i] |= t[i];
          if (isSettled(t[i])) settled++;
        }
        weakest = Math.min(weakest, settled);
      }
      if (weakest === Infinity) return false;
      const queue = new Set<number>();
      for (let i = 0; i < state.length; i++) {
        if (union[i] === state[i]) continue;
        state[i] = union[i];
        for (const l of crossingLines(spec, i)) queue.add(l);
      }
      if (queue.size > 0) {
        if (!propagate(state, spec, [...queue])) return false;
        changed = true;
      }
      scores[id] = weakest;
    }
  }
  return true;
}

function settle(state: Uint16Array, spec: Spec, queue: number[]): Int32Array | null {
  if (!propagate(state, spec, queue)) return null;
  const scores = new Int32Array(state.length);
  return probe(state, spec, scores) ? scores : null;
}

/** Cells of each color the clues ask for, indexed by color. */
export function colorTotals(clues: ColorRun[][], colors: number): number[] {
  const out = new Array<number>(colors + 1).fill(0);
  for (const { count, color } of clues.flat()) out[color] = (out[color] ?? 0) + count;
  return out;
}

export class ColorNonogramModel implements ConstraintModel {
  private constructor(
    private readonly spec: Spec,
    private readonly state: Uint16Array,
    /** Per-cell probe scores from settling this state; null when the state is dead. */
    private readonly scores: Int32Array | null
  ) {}

  static fromCanon(canon: ColorNonogramCanon): ColorNonogramModel {
    const spec = buildSpec(canon);
    const state = new Uint16Array(spec.rows * spec.cols).fill(spec.full);
    // Rows and columns count the same cells of each color, so a mismatch (typically a
    // misread clue) is unsolvable before any search.
    const byRow = colorTotals(canon.rowClues, canon.palette.length);
    const byCol = colorTotals(canon.colClues, canon.palette.length);
    if (byRow.some((n, c) => n !== byCol[c])) return new ColorNonogramModel(spec, state, null);
    return new ColorNonogramModel(spec, state, settle(state, spec, allLines(spec)));
  }

  isDead(): boolean {
    return this.scores === null;
  }

  isSolved(): boolean {
    return this.scores !== null && this.state.every(isSettled);
  }

  /** The unsettled cell whose weakest trial settled the most, so the tree stays shallow. */
  selectBranch(): Branch | null {
    if (!this.scores) return null;
    let best = -1;
    for (let id = 0; id < this.state.length; id++) {
      if (!isSettled(this.state[id]) && (best < 0 || this.scores[id] > this.scores[best])) best = id;
    }
    return best < 0 ? null : { id: best, candidates: valuesIn(this.state[best]) };
  }

  assign(id: number, value: number): ColorNonogramModel {
    const state = this.state.slice();
    state[id] = 1 << value;
    return new ColorNonogramModel(this.spec, state, settle(state, this.spec, crossingLines(this.spec, id)));
  }

  /** The picture: rows x cols of 0 (empty) or a palette color. */
  solution(): number[][] {
    const { rows, cols } = this.spec;
    return Array.from({ length: rows }, (_, r) =>
      Array.from(this.state.subarray(r * cols, (r + 1) * cols), valueOf)
    );
  }
}
