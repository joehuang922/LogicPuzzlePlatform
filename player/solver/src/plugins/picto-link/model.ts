import { Branch, ConstraintModel } from "../../types";
import { SearchBudgetExceeded } from "../../drivers";

/** Canonical Picto Link (schemas/canon/picto-link.json): 0 empty, n > 0 a clue. */
export interface PictoLinkCanon {
  cells: number[][];
}

/** The answer shape: path segments between cell centres, and the filled `1` clues. */
export interface PictoLinkSolution {
  edges: { h: number[][]; v: number[][] };
  singles: [number, number][];
}

/**
 * Cap on path enumeration (DFS steps over all clue pairs). The production boards (up to
 * 30x30, clues up to 15) need a few thousand; their clues are dense enough to wall most
 * routes off. A sparse board with long clues could need billions, so past the cap the
 * model reports "unknown" (see {@link PictoLinkModel.isDead}) instead of hanging the gate.
 */
export const MAX_ENUMERATION_STEPS = 5_000_000;

interface Spec {
  rows: number;
  cols: number;
  /** Clue cells of value >= 2, in reading order; a clue's index is its variable id. */
  clueCells: number[];
  /** Candidate paths: cell ids from one endpoint to the other. */
  paths: Int32Array[];
  /** Per path, its two endpoint clues. */
  pathClues: [number, number][];
  /** Per clue, the paths ending on it. */
  cluePaths: number[][];
  /** Per cell, the paths covering it (endpoints included). */
  cellPaths: number[][];
  /** Cells of the `1` clues, each a whole path of its own. */
  singles: number[];
  /** Enumeration ran past {@link MAX_ENUMERATION_STEPS}. */
  tooBig: boolean;
}

/**
 * Every simple path of exactly n cells joining two clues of value n, through empty cells
 * only. Each unordered pair is walked once, from its earlier clue in reading order;
 * a walk is cut when the cells left can't reach the partner (Manhattan distance).
 */
function buildSpec(canon: PictoLinkCanon): Spec {
  const rows = canon.cells.length;
  const cols = canon.cells[0]?.length ?? 0;
  const at = (x: number) => canon.cells[Math.floor(x / cols)]?.[x % cols] ?? 0;
  const clueCells: number[] = [];
  const singles: number[] = [];
  const clueOf = new Map<number, number>();
  for (let x = 0; x < rows * cols; x++) {
    const v = at(x);
    if (v === 1) singles.push(x);
    else if (v >= 2) {
      clueOf.set(x, clueCells.length);
      clueCells.push(x);
    }
  }

  const paths: Int32Array[] = [];
  const pathClues: [number, number][] = [];
  const used = new Uint8Array(rows * cols);
  const trail: number[] = [];
  let steps = 0;
  let tooBig = false;

  for (let a = 0; a < clueCells.length && !tooBig; a++) {
    const start = clueCells[a];
    const n = at(start);
    const r0 = Math.floor(start / cols);
    const c0 = start % cols;
    for (let b = a + 1; b < clueCells.length && !tooBig; b++) {
      const end = clueCells[b];
      if (at(end) !== n) continue;
      const r1 = Math.floor(end / cols);
      const c1 = end % cols;
      const dist = Math.abs(r1 - r0) + Math.abs(c1 - c0);
      if (dist > n - 1 || (n - 1 - dist) % 2 !== 0) continue;
      const walk = (x: number, len: number): void => {
        if (++steps > MAX_ENUMERATION_STEPS) {
          tooBig = true;
          return;
        }
        if (x === end) {
          if (len === n) {
            paths.push(Int32Array.from(trail));
            pathClues.push([a, b]);
          }
          return;
        }
        if (len === n) return;
        const r = Math.floor(x / cols);
        const c = x % cols;
        if (Math.abs(r1 - r) + Math.abs(c1 - c) > n - len) return;
        const next = [
          r > 0 ? x - cols : -1,
          r < rows - 1 ? x + cols : -1,
          c > 0 ? x - 1 : -1,
          c < cols - 1 ? x + 1 : -1,
        ];
        for (const y of next) {
          if (y < 0 || used[y] || (y !== end && at(y) !== 0)) continue;
          used[y] = 1;
          trail.push(y);
          walk(y, len + 1);
          trail.pop();
          used[y] = 0;
          if (tooBig) return;
        }
      };
      used[start] = 1;
      trail.push(start);
      walk(start, 1);
      trail.pop();
      used[start] = 0;
    }
  }

  const cluePaths: number[][] = clueCells.map(() => []);
  const cellPaths: number[][] = Array.from({ length: rows * cols }, () => []);
  paths.forEach((p, id) => {
    const [a, b] = pathClues[id];
    cluePaths[a].push(id);
    cluePaths[b].push(id);
    for (const x of p) cellPaths[x].push(id);
  });
  return { rows, cols, clueCells, paths, pathClues, cluePaths, cellPaths, singles, tooBig };
}

/**
 * Native CSP solver for Picto Link (puzzle type 27). One variable per clue of value
 * n >= 2, its domain the enumerated paths ending on it (a path is shared by its two
 * endpoint clues). `1` clues are fixed singles. Propagated to a fixpoint:
 *
 *  - A clue with no path left is a dead end.
 *  - The cells every remaining path of a clue shares belong to that clue's path, so any
 *    other clue's path over them goes. With one path left that is the whole path, which
 *    also takes its partner clue (the partner cell is on it).
 *
 * At the fixpoint, every clue down to one path means those paths are pairwise disjoint,
 * so `isSolved` only checks counts. Failed-literal probing over every live path runs at
 * construction and after each search assignment. Branching is on the clue with the
 * fewest paths; a solution picks exactly one path per clue, so nothing is counted twice.
 */
export class PictoLinkModel implements ConstraintModel<PictoLinkSolution> {
  private constructor(
    private readonly spec: Spec,
    private readonly alive: Uint8Array, // per path
    private readonly count: Int32Array, // per clue: live paths
    private readonly dead: boolean
  ) {}

  static fromCanon(canon: PictoLinkCanon): PictoLinkModel {
    const spec = buildSpec(canon);
    const count = Int32Array.from(spec.cluePaths.map((l) => l.length));
    const model = new PictoLinkModel(spec, new Uint8Array(spec.paths.length).fill(1), count, false);
    if (spec.tooBig) return model;
    return model.propagate(spec.clueCells.map((_, k) => k)).probe();
  }

  /**
   * Also where an over-large enumeration surfaces: the drivers call this first inside
   * their budget guard, so throwing the budget error makes the gate say "unknown".
   */
  isDead(): boolean {
    if (this.spec.tooBig) throw new SearchBudgetExceeded(0);
    return this.dead;
  }

  isSolved(): boolean {
    if (this.dead || this.spec.tooBig) return false;
    for (let k = 0; k < this.count.length; k++) if (this.count[k] !== 1) return false;
    return true;
  }

  selectBranch(): Branch | null {
    const { spec, count, alive } = this;
    let best = -1;
    for (let k = 0; k < count.length; k++) if (count[k] > 1 && (best < 0 || count[k] < count[best])) best = k;
    if (best < 0) return null;
    return { id: best, candidates: spec.cluePaths[best].filter((id) => alive[id]) };
  }

  assign(clue: number, path: number): ConstraintModel<PictoLinkSolution> {
    const m = this.choose(clue, path);
    return m.dead ? m : m.probe();
  }

  solution(): PictoLinkSolution {
    const { rows, cols, paths, singles } = this.spec;
    const h = Array.from({ length: rows }, () => new Array<number>(Math.max(cols - 1, 0)).fill(0));
    const v = Array.from({ length: Math.max(rows - 1, 0) }, () => new Array<number>(cols).fill(0));
    paths.forEach((p, id) => {
      if (!this.alive[id]) return;
      for (let i = 0; i + 1 < p.length; i++) {
        const x = Math.min(p[i], p[i + 1]);
        const y = Math.max(p[i], p[i + 1]);
        const r = Math.floor(x / cols);
        const c = x % cols;
        if (y === x + 1) h[r][c] = 1;
        else v[r][c] = 1;
      }
    });
    return { edges: { h, v }, singles: singles.map((x) => [Math.floor(x / cols), x % cols]) };
  }

  // -- propagation ------------------------------------------------------------

  private toDead(): PictoLinkModel {
    return new PictoLinkModel(this.spec, this.alive, this.count, true);
  }

  private copy(): PictoLinkModel {
    return new PictoLinkModel(this.spec, Uint8Array.from(this.alive), Int32Array.from(this.count), false);
  }

  /** Clue takes `path`: every other path of it goes. */
  private choose(clue: number, path: number): PictoLinkModel {
    const [a, b] = this.spec.pathClues[path] ?? [-1, -1];
    if (!this.alive[path] || (a !== clue && b !== clue)) return this.toDead();
    const m = this.copy();
    const touched: number[] = [];
    for (const id of this.spec.cluePaths[clue]) if (id !== path && m.alive[id]) m.kill(id, touched);
    touched.push(clue);
    return m.propagate(touched);
  }

  /** `path` goes. */
  private without(path: number): PictoLinkModel {
    const m = this.copy();
    const touched: number[] = [];
    m.kill(path, touched);
    return m.propagate(touched);
  }

  /** Remove a path; both its clues go on the queue. */
  private kill(id: number, queue: number[]): void {
    this.alive[id] = 0;
    const [a, b] = this.spec.pathClues[id];
    this.count[a]--;
    this.count[b]--;
    queue.push(a, b);
  }

  /** The clue rule to a fixpoint from the queued clues, mutating this model. */
  private propagate(queue: number[]): PictoLinkModel {
    const { spec } = this;
    const queued = new Uint8Array(spec.clueCells.length);
    const q: number[] = [];
    const push = (k: number) => {
      if (!queued[k]) {
        queued[k] = 1;
        q.push(k);
      }
    };
    queue.forEach(push);
    const shared = new Int32Array(spec.rows * spec.cols);
    while (q.length > 0) {
      const k = q.pop()!;
      queued[k] = 0;
      if (this.count[k] === 0) return this.toDead();
      // Cells on every live path of k.
      const live = spec.cluePaths[k].filter((id) => this.alive[id]);
      for (const x of spec.paths[live[0]]) shared[x] = 0;
      for (const id of live) for (const x of spec.paths[id]) shared[x]++;
      const killed: number[] = [];
      for (const x of spec.paths[live[0]]) {
        if (shared[x] !== live.length) continue;
        for (const id of spec.cellPaths[x]) {
          if (!this.alive[id]) continue;
          const [a, b] = spec.pathClues[id];
          if (a === k || b === k) continue;
          this.kill(id, killed);
        }
      }
      for (const j of killed) {
        if (this.count[j] === 0) return this.toDead();
        push(j);
      }
    }
    return this;
  }

  /**
   * Failed-literal probing: a path whose choice propagates to a dead end goes. Repeats
   * until no probe removes anything.
   */
  private probe(): PictoLinkModel {
    if (this.dead) return this;
    let m: PictoLinkModel = this;
    for (let changed = true; changed; ) {
      changed = false;
      for (let id = 0; id < m.spec.paths.length; id++) {
        if (!m.alive[id]) continue;
        const [a] = m.spec.pathClues[id];
        if (m.count[a] === 1) continue;
        if (m.choose(a, id).dead) {
          m = m.without(id);
          if (m.dead) return m;
          changed = true;
        }
      }
    }
    return m;
  }
}
