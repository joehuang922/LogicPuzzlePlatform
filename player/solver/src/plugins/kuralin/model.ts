import { Branch, ConstraintModel } from "../../types";
import {
  Lattice, ParityDSU, Paths, UNDECIDED, OFF, ON,
  buildLattice, edgeGrids, forbidClosing, isConnectable, isSingleLoop,
} from "../loop/lattice";

/**
 * Canonical Kuralin representation, mirroring the frontend `KuralinCanon`: circles sit on
 * grid lines in doubled coordinates (cell (r, c) has its centre at (2r+1, 2c+1)), so each
 * touches the 2 cells of an edge or the 4 of a corner. `color`: 0 white (loop cells are the
 * majority), 1 black (shaded cells are), 2 gray (as many of each).
 */
export interface KuralinCanon {
  width: number;
  height: number;
  circles: { dr: number; dc: number; color: number }[];
}

/**
 * The solver's solution, in the frontend `KuralinAnswer` shape: `blacks` is rows x cols
 * (1 shaded), `edges` the loop between cell centres (h: rows x (cols-1), v: (rows-1) x cols).
 */
export interface KuralinSolution {
  blacks: number[][];
  edges: { h: number[][]; v: number[][] };
}

/** A circle as a count: between `min` and `max` of `cells` are shaded. */
interface CircleRule {
  cells: number[];
  min: number;
  max: number;
}

/**
 * Static per-puzzle metadata. Variables live in one state array: the lattice's edges
 * first, then one "shaded" variable per cell at `edgeCount + cell`.
 */
interface Spec extends Lattice {
  varCount: number;
  circles: CircleRule[];
  /** Cell id -> the circles touching it. */
  circlesOfCell: CircleRule[][];
  /** All zero: Paths' touched-cell count is unused here. */
  noMark: Uint8Array;
}

/** The rows (or columns) a doubled coordinate touches: one at a centre, two on a line. */
const touched = (d: number): number[] => (d % 2 === 1 ? [(d - 1) / 2] : [d / 2 - 1, d / 2]);

function buildSpec(canon: KuralinCanon): Spec {
  const rows = canon.height;
  const cols = canon.width;
  const lat = buildLattice(rows, cols);
  const circles: CircleRule[] = [];
  const circlesOfCell: CircleRule[][] = Array.from({ length: lat.nodeCount }, () => []);
  for (const { dr, dc, color } of canon.circles) {
    const cells = touched(dr)
      .flatMap((r) => touched(dc).map((c) => [r, c]))
      .filter(([r, c]) => r >= 0 && c >= 0 && r < rows && c < cols)
      .map(([r, c]) => r * cols + c);
    const half = cells.length / 2;
    const rule: CircleRule = {
      cells,
      min: color === 1 ? Math.floor(half) + 1 : color === 2 ? half : 0,
      max: color === 0 ? Math.ceil(half) - 1 : color === 2 ? half : cells.length,
    };
    circles.push(rule);
    for (const x of cells) circlesOfCell[x].push(rule);
  }
  return { ...lat, varCount: lat.edgeCount + lat.nodeCount, circles, circlesOfCell, noMark: new Uint8Array(lat.nodeCount) };
}

/**
 * Native CSP solver for Kuralin (puzzle type 28), built like Yajilin's: variables are the
 * edges between adjacent cells (on the loop or not) and each cell's "shaded" flag.
 * Propagated to a fixpoint on every assignment:
 *
 *  - Cell rule: a shaded cell has no lines, any other cell exactly two.
 *  - Circle rule: the shaded cells a circle touches stay within its bounds.
 *  - Inside/outside colouring, single-loop rule and connectivity, shared with Masyu
 *    (`../loop/lattice`): every unshaded cell is a cell the loop must visit.
 *
 * All are necessary conditions, so forcing is sound and the search stays complete; the
 * leaf check in `isSolved` confirms the ON edges form one loop. Construction ends with
 * failed-literal probing over every variable. Unlike Yajilin, shaded cells may touch, so
 * nothing limits a shaded area but the circles and the loop having to be one.
 */
export class KuralinModel implements ConstraintModel<KuralinSolution> {
  private constructor(
    private readonly spec: Spec,
    private readonly state: Int8Array,
    private readonly dsu: ParityDSU,
    private readonly loops: Paths,
    private readonly dead: boolean,
  ) {}

  static fromCanon(canon: KuralinCanon): KuralinModel {
    const spec = buildSpec(canon);
    const state = new Int8Array(spec.varCount).fill(UNDECIDED);
    const model = new KuralinModel(spec, state, ParityDSU.create(spec.faceCount), Paths.create(spec.nodeCount), false);
    if (spec.edgeCount === 0) return model.toDead();
    return model.propagate([], true).probe();
  }

  isDead(): boolean {
    return this.dead;
  }

  isSolved(): boolean {
    if (this.dead) return false;
    for (let v = 0; v < this.spec.varCount; v++) if (this.state[v] === UNDECIDED) return false;
    return isSingleLoop(this.spec, this.state);
  }

  selectBranch(): Branch | null {
    const { spec, state, loops } = this;
    let best = -1;
    let bestScore = Infinity;
    for (let v = 0; v < spec.varCount && bestScore > 0; v++) {
      if (state[v] !== UNDECIDED) continue;
      let score: number;
      if (v < spec.edgeCount) {
        // An edge at a cell the loop already enters must be decided for the loop to go on.
        const [a, b] = spec.endpoints[v];
        score = loops.degree[a] === 1 || loops.degree[b] === 1 ? 0 : 3;
      } else {
        score = spec.circlesOfCell[v - spec.edgeCount].length > 0 ? 1 : 2;
      }
      if (score < bestScore) {
        bestScore = score;
        best = v;
      }
    }
    if (best === -1) return null;
    return { id: best, candidates: [ON, OFF] };
  }

  assign(id: number, value: number): ConstraintModel<KuralinSolution> {
    return this.assignRaw(id, value);
  }

  private assignRaw(id: number, value: number): KuralinModel {
    if (this.state[id] !== UNDECIDED) return this.state[id] === value ? this : this.toDead();
    const state = Int8Array.from(this.state);
    state[id] = value;
    return new KuralinModel(this.spec, state, this.dsu.clone(), this.loops.clone(), false).propagate([id], false);
  }

  solution(): KuralinSolution {
    const { rows, cols, edgeCount } = this.spec;
    const blacks = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) => (this.state[edgeCount + r * cols + c] === ON ? 1 : 0)),
    );
    return { blacks, edges: edgeGrids(this.spec, this.state) };
  }

  // -- propagation ------------------------------------------------------------

  /** Failed-literal probing over every variable, to a fixpoint. */
  private probe(): KuralinModel {
    let m: KuralinModel = this;
    for (let changed = true; changed && !m.dead; ) {
      changed = false;
      for (let v = 0; v < m.spec.varCount && !m.dead; v++) {
        if (m.state[v] !== UNDECIDED) continue;
        const on = m.assignRaw(v, ON);
        if (on.dead) {
          m = m.assignRaw(v, OFF);
          changed = true;
          continue;
        }
        const off = m.assignRaw(v, OFF);
        if (off.dead) {
          m = on;
          changed = true;
        }
      }
    }
    return m;
  }

  private toDead(): KuralinModel {
    return new KuralinModel(this.spec, this.state, this.dsu, this.loops, true);
  }

  /**
   * Run every rule to a fixpoint, mutating this model's arrays in place (the caller copied
   * them). `seed` lists variables that just changed; `initial` first applies every cell
   * and circle rule once.
   */
  private propagate(seed: number[], initial: boolean): KuralinModel {
    const { spec, state, dsu, loops } = this;
    const E = spec.edgeCount;
    const queue = [...seed];
    let qi = 0;
    const merged: number[] = [];

    const force = (v: number, value: number): boolean => {
      const cur = state[v];
      if (cur === value) return true;
      if (cur !== UNDECIDED) return false;
      state[v] = value;
      queue.push(v);
      return true;
    };

    if (initial) {
      for (let x = 0; x < spec.nodeCount; x++) if (!this.applyCell(x, force)) return this.toDead();
      for (const circle of spec.circles) if (!this.applyCircle(circle, force)) return this.toDead();
    }

    for (;;) {
      while (qi < queue.length) {
        const v = queue[qi++];
        if (v < E) {
          const [a, b] = spec.endpoints[v];
          if (!this.applyCell(a, force) || !this.applyCell(b, force)) return this.toDead();
          const [fa, fb] = spec.facesOfEdge[v];
          if (!dsu.relate(fa, fb, state[v] === ON ? 1 : 0, merged)) return this.toDead();
          if (state[v] === ON) loops.add(a, b, spec.noMark);
          while (merged.length > 0) {
            for (const e of spec.edgesOfFace[merged.pop()!]) {
              if (state[e] !== UNDECIDED) continue;
              const [ga, gb] = spec.facesOfEdge[e];
              const rel = dsu.related(ga, gb);
              if (rel >= 0 && !force(e, rel === 1 ? ON : OFF)) return this.toDead();
            }
          }
        } else {
          const x = v - E;
          if (!this.applyCell(x, force)) return this.toDead();
          for (const circle of spec.circlesOfCell[x]) if (!this.applyCircle(circle, force)) return this.toDead();
        }
      }
      if (!this.applyLoopRule(force)) return this.toDead();
      if (qi < queue.length) continue;
      return isConnectable(spec, state, (x) => state[E + x] === OFF) ? this : this.toDead();
    }
  }

  /**
   * The single-loop rule. A closed cycle must be the whole answer: dead unless it is the
   * only path and no unshaded cell is left off it, and then every other edge is OFF.
   * Otherwise an edge closing a path is OFF unless that could finish the puzzle: the path
   * is the only one and every cell not on it may still be shaded.
   */
  private applyLoopRule(force: (v: number, value: number) => boolean): boolean {
    const { spec, state, loops } = this;
    const E = spec.edgeCount;
    let stranded = false; // an unshaded cell the loop doesn't reach yet
    for (let x = 0; x < spec.nodeCount && !stranded; x++) {
      if (state[E + x] === OFF && loops.degree[x] === 0) stranded = true;
    }
    if (loops.closed) {
      if (loops.paths !== 1 || stranded) return false;
      for (let e = 0; e < E; e++) if (state[e] === UNDECIDED && !force(e, OFF)) return false;
      return true;
    }
    if (loops.paths === 1 && !stranded) return true;
    // Whether closing is legal can change both ways here (a stranded cell can join the
    // path), so check every path, not just the ones whose ends just moved.
    return forbidClosing(spec, state, loops, [], true, force);
  }

  /** A cell is shaded with no lines, or unshaded with exactly two. */
  private applyCell(x: number, force: (v: number, value: number) => boolean): boolean {
    const { spec, state } = this;
    const incident = spec.edgesOfNode[x];
    let on = 0;
    let undecided = 0;
    for (const e of incident) {
      if (state[e] === ON) on++;
      else if (state[e] === UNDECIDED) undecided++;
    }
    if (on > 2) return false;
    const shade = spec.edgeCount + x;
    if (on > 0 && !force(shade, OFF)) return false;
    if (on + undecided < 2 && !force(shade, ON)) return false;
    if (state[shade] === UNDECIDED || undecided === 0) return true;
    let rest: number;
    if (state[shade] === ON || on === 2) rest = OFF;
    else if (on + undecided === 2) rest = ON;
    else return true;
    for (const e of incident) if (state[e] === UNDECIDED && !force(e, rest)) return false;
    return true;
  }

  /** Bounds on how many of a circle's cells are shaded. */
  private applyCircle({ cells, min, max }: CircleRule, force: (v: number, value: number) => boolean): boolean {
    const { spec, state } = this;
    let shaded = 0;
    let undecided = 0;
    for (const x of cells) {
      const s = state[spec.edgeCount + x];
      if (s === ON) shaded++;
      else if (s === UNDECIDED) undecided++;
    }
    if (shaded > max || shaded + undecided < min) return false;
    if (undecided === 0) return true;
    let rest: number;
    if (shaded === max) rest = OFF;
    else if (shaded + undecided === min) rest = ON;
    else return true;
    for (const x of cells) {
      if (state[spec.edgeCount + x] === UNDECIDED && !force(spec.edgeCount + x, rest)) return false;
    }
    return true;
  }
}
