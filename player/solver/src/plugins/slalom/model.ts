import { Branch, ConstraintModel } from "../../types";
import {
  Lattice, ParityDSU, Paths, UNDECIDED, OFF, ON,
  buildLattice, edgeGrids, forbidClosing, isConnectable, isSingleLoop,
} from "../loop/lattice";

/**
 * Canonical Slalom representation, mirroring the frontend `SlalomCanon`: `cells` is
 * rows x cols (0 empty, 1 wall), `start` the circled cell the loop passes through, and
 * each gate a run of cells: a "v" gate runs down column `line` over rows from..to (the
 * loop crosses it horizontally), an "h" gate along row `line` over columns from..to.
 * `number` is the gate's place in the crossing order, or null when its order is free.
 */
export interface SlalomCanon {
  cells: number[][];
  start: { row: number; col: number };
  gateCount: number;
  gates: { orientation: "h" | "v"; line: number; from: number; to: number; number: number | null }[];
}

/** The loop between cell centres (h: rows x (cols-1), v: (rows-1) x cols), 1 = on it. */
export type SlalomTrail = { h: number[][]; v: number[][] };

/**
 * The construction-time probing budget, in probes x board cells, and a wall-clock
 * backstop. The gate's time budget only covers the search, and building runs inside the
 * create/update request, so a big board must not probe for long: the 17x17 sample probes
 * to its fixpoint in about 0.4M; a 45x31 board stops after about 700 probes (~2s here).
 */
const PROBE_WORK = 1_000_000;
const PROBE_MS = 3_000;

/** Static per-puzzle metadata. The state array holds only the lattice's edges. */
interface Spec extends Lattice {
  start: number;
  /** Gate id -> its cells. */
  gateCells: number[][];
  /** Gate id -> its required position (1-based), or 0 when free. */
  gateNumber: Int32Array;
  /** Cell id -> its gate, -1 for none, -2 for a cell in two gates. */
  gateOf: Int32Array;
  /**
   * Gate cell x -> the two cells it is crossed between (`sides[2x]`, `sides[2x+1]`; -1
   * off the board): left/right of a "v" gate cell, above/below an "h" one.
   */
  sides: Int32Array;
  /** Position (1-based) -> the gate numbered with it, or -1. */
  gateAt: Int32Array;
  /** The start and every gate cell, for `Paths`' touched count. */
  mark: Uint8Array;
  /** The touched count of a path through the start and one cell of every gate. */
  markCount: number;
  /** Whether the canon is self-consistent enough to have any answer. */
  valid: boolean;
}

function buildSpec(canon: SlalomCanon): Spec {
  const rows = canon.cells.length;
  const cols = canon.cells[0]?.length ?? 0;
  const lat = buildLattice(rows, cols);
  const n = lat.nodeCount;
  const inside = (r: number, c: number) => r >= 0 && c >= 0 && r < rows && c < cols;
  let valid = rows > 0 && cols > 0;

  const { row: sr, col: sc } = canon.start;
  const start = inside(sr, sc) ? sr * cols + sc : -1;
  if (start < 0 || canon.cells[sr][sc] === 1) valid = false;

  const N = canon.gates.length;
  if (N !== canon.gateCount || N === 0) valid = false;
  const gateCells: number[][] = [];
  const gateNumber = new Int32Array(N);
  const gateOf = new Int32Array(n).fill(-1);
  const gateAt = new Int32Array(N + 1).fill(-1);
  const sides = new Int32Array(2 * n).fill(-1);
  canon.gates.forEach((g, gi) => {
    const cells: number[] = [];
    for (let i = Math.min(g.from, g.to); i <= Math.max(g.from, g.to); i++) {
      const [r, c] = g.orientation === "v" ? [i, g.line] : [g.line, i];
      if (!inside(r, c)) continue;
      const x = r * cols + c;
      cells.push(x);
      const [dr, dc] = g.orientation === "v" ? [0, 1] : [1, 0];
      if (inside(r - dr, c - dc)) sides[2 * x] = (r - dr) * cols + (c - dc);
      if (inside(r + dr, c + dc)) sides[2 * x + 1] = (r + dr) * cols + (c + dc);
      // A cell in two gates would be crossed in both directions at once: nothing visits it.
      gateOf[x] = gateOf[x] === -1 ? gi : -2;
    }
    gateCells.push(cells);
    const num = g.number ?? 0;
    gateNumber[gi] = num;
    if (num > 0) {
      if (num > N || gateAt[num] !== -1) valid = false;
      else gateAt[num] = gi;
    }
  });

  // The gate rule lets a live model touch at most one cell per gate, so a path touches
  // them all once it touches one cell of every gate, plus the start when it is off them.
  const mark = new Uint8Array(n);
  if (start >= 0) mark[start] = 1;
  for (const cells of gateCells) for (const x of cells) mark[x] = 1;
  const markCount = N + (start >= 0 && gateOf[start] === -1 ? 1 : 0);

  return { ...lat, start, gateCells, gateNumber, gateOf, sides, gateAt, mark, markCount, valid };
}

/**
 * Native CSP solver for Slalom (puzzle type 10). Variables are the edges between adjacent
 * cell centres, each OFF or ON. Propagated to a fixpoint on every assignment:
 *
 *  - Static: walls take no lines; a gate cell takes no line along its gate (the loop
 *    crosses a gate, never runs along it), so on a gate cell the loop goes straight
 *    across. A cell in two gates takes no lines at all.
 *  - Node rule: every cell has degree 0 or 2 (cells are optional); the start has 2.
 *  - Gate rule: each gate is crossed exactly once — exactly one of its cells is on the
 *    loop. One visited cell switches the rest off; one cell left that could still be
 *    crossed is forced on.
 *  - Inside/outside colouring, single-loop rule and connectivity, shared with Masyu and
 *    Yajilin (`../loop/lattice`). A path may close only once it is the only path and
 *    touches the start and a cell of every gate.
 *  - Reach: every ON edge lies on the loop through the start, so an edge the start can't
 *    reach over not-OFF edges is OFF, and each gate needs a crossable cell it can reach.
 *  - Order: walking out of the start along both arms of its path gives the gates crossed
 *    so far from either end of the loop. The numbered gates must match their positions
 *    in one of the two directions (the loop has no fixed direction).
 *  - Zone parity: the cells off every gate split, over not-OFF edges, into gate-free
 *    zones. Between two crossings the loop stays in one zone, so each zone is entered
 *    and left by crossings in pairs: an even number of the chosen gate cells' sides lie
 *    in it. With one gate's choice left open, that forces which of its cells can't be it.
 *  - Order distance: a gate numbered p is the p-th crossing one way round the loop and
 *    the (N-p+1)-th the other, so one side of its crossing cell must be reachable from
 *    the start in at most p-1 crossings and the other in at most N-p (fewest crossings
 *    over not-OFF edges, a lower bound). Gates 1 and N sit on the start's own zone.
 *
 * All are necessary conditions, so forcing is sound and the search stays complete; the
 * leaf check in `isSolved` reruns the player's completion rule (web `validateSolution`).
 * Branching only on edges means a loop and its reverse are one solution, and free gate
 * orders are never branched on, so uniqueness counts loops, not orderings.
 */
export class SlalomModel implements ConstraintModel<SlalomTrail> {
  private constructor(
    private readonly spec: Spec,
    private readonly state: Int8Array,
    private readonly dsu: ParityDSU,
    private readonly loops: Paths,
    private readonly dead: boolean,
  ) {}

  static fromCanon(canon: SlalomCanon): SlalomModel {
    const spec = buildSpec(canon);
    const state = new Int8Array(spec.edgeCount).fill(UNDECIDED);
    const model = new SlalomModel(spec, state, ParityDSU.create(spec.faceCount), Paths.create(spec.nodeCount), false);
    if (!spec.valid || spec.edgeCount === 0) return model.toDead();
    return model.propagate([], canon).probe();
  }

  isDead(): boolean {
    return this.dead;
  }

  isSolved(): boolean {
    if (this.dead) return false;
    for (let e = 0; e < this.spec.edgeCount; e++) if (this.state[e] === UNDECIDED) return false;
    return isSingleLoop(this.spec, this.state) && this.crossingOrderOk();
  }

  selectBranch(): Branch | null {
    const { spec, state, loops } = this;
    // The ends of the start's path: growing it is what lets the order check bite.
    const startEnds: number[] = [];
    if (loops.degree[spec.start] === 1) startEnds.push(spec.start, loops.mate[spec.start]);
    else if (loops.degree[spec.start] === 2) {
      for (const x of this.armEnds()) startEnds.push(x);
    }
    let best = -1;
    let bestScore = Infinity;
    for (let e = 0; e < spec.edgeCount; e++) {
      if (state[e] !== UNDECIDED) continue;
      const [a, b] = spec.endpoints[e];
      let score: number;
      if (startEnds.includes(a) || startEnds.includes(b)) score = 0;
      else if (loops.degree[a] === 1 || loops.degree[b] === 1) score = 1;
      else if (spec.gateOf[a] >= 0 || spec.gateOf[b] >= 0) score = 2;
      else score = 3;
      if (score < bestScore) {
        bestScore = score;
        best = e;
        if (score === 0) break;
      }
    }
    if (best === -1) return null;
    return { id: best, candidates: [ON, OFF] };
  }

  assign(id: number, value: number): ConstraintModel<SlalomTrail> {
    const m = this.assignRaw(id, value);
    return m.dead ? m : m.probeEnds();
  }

  /**
   * Failed-literal probing on just the undecided edges at the ends of the start's path,
   * where search grows the loop, to a fixpoint. Full probing at every node settled the
   * 17x17 sample in a tenth of the nodes but cost ten times as much.
   */
  private probeEnds(): SlalomModel {
    let m: SlalomModel = this;
    for (let changed = true; changed && !m.dead; ) {
      changed = false;
      const ends = m.loops.degree[m.spec.start] === 1
        ? [m.spec.start, m.loops.mate[m.spec.start]]
        : m.armEnds();
      for (const x of ends) {
        for (const e of m.spec.edgesOfNode[x]) {
          if (m.dead || m.state[e] !== UNDECIDED) continue;
          const on = m.assignRaw(e, ON);
          if (on.dead) {
            m = m.assignRaw(e, OFF);
            changed = true;
            continue;
          }
          const off = m.assignRaw(e, OFF);
          if (off.dead) {
            m = on;
            changed = true;
          }
        }
      }
    }
    return m;
  }

  private assignRaw(id: number, value: number): SlalomModel {
    if (this.state[id] !== UNDECIDED) return this.state[id] === value ? this : this.toDead();
    const state = Int8Array.from(this.state);
    state[id] = value;
    return new SlalomModel(this.spec, state, this.dsu.clone(), this.loops.clone(), false).propagate([id], null);
  }

  solution(): SlalomTrail {
    return edgeGrids(this.spec, this.state);
  }

  // -- propagation ------------------------------------------------------------

  /** Failed-literal probing over every edge, to a fixpoint (as in Masyu). */
  private probe(): SlalomModel {
    let m: SlalomModel = this;
    // Each probe propagates (several distance passes over the board), so probing stops at
    // PROBE_WORK / PROBE_MS. Stopping early is sound: it only leaves more to the search.
    const limit = Math.floor(PROBE_WORK / Math.max(m.spec.nodeCount, 1));
    const deadline = Date.now() + PROBE_MS;
    let probes = 0;
    const more = () => probes < limit && Date.now() < deadline;
    for (let changed = true; changed && !m.dead && more(); ) {
      changed = false;
      for (let e = 0; e < m.spec.edgeCount && !m.dead && more(); e++) {
        if (m.state[e] !== UNDECIDED) continue;
        probes += 2;
        const on = m.assignRaw(e, ON);
        if (on.dead) {
          m = m.assignRaw(e, OFF);
          changed = true;
          continue;
        }
        const off = m.assignRaw(e, OFF);
        if (off.dead) {
          m = on;
          changed = true;
        }
      }
    }
    return m;
  }

  private toDead(): SlalomModel {
    return new SlalomModel(this.spec, this.state, this.dsu, this.loops, true);
  }

  /**
   * Run every rule to a fixpoint, mutating this model's arrays in place (the caller copied
   * them). `seed` lists edges whose state just changed; `initial` (the canon, at
   * construction) first applies the static rules and every node and gate rule once.
   */
  private propagate(seed: number[], initial: SlalomCanon | null): SlalomModel {
    const { spec, state, dsu, loops } = this;
    const queue = [...seed];
    let qi = 0;
    const merged: number[] = [];
    const ends: number[] = [];
    let recheckAll = false;

    const force = (edge: number, value: number): boolean => {
      const cur = state[edge];
      if (cur === value) return true;
      if (cur !== UNDECIDED) return false;
      state[edge] = value;
      queue.push(edge);
      return true;
    };

    if (initial) {
      const { cols } = spec;
      for (let x = 0; x < spec.nodeCount; x++) {
        const r = Math.floor(x / cols);
        const c = x % cols;
        const wall = initial.cells[r][c] === 1;
        const g = spec.gateOf[x];
        for (const e of spec.edgesOfNode[x]) {
          const horizontal = e < spec.hCount;
          let off = wall || g === -2;
          if (g >= 0) off ||= initial.gates[g].orientation === "v" ? !horizontal : horizontal;
          if (off && !force(e, OFF)) return this.toDead();
        }
      }
      for (let x = 0; x < spec.nodeCount; x++) if (!this.applyNode(x, force)) return this.toDead();
      for (let g = 0; g < spec.gateCells.length; g++) if (!this.applyGate(g, force)) return this.toDead();
    }

    for (;;) {
      while (qi < queue.length) {
        const edge = queue[qi++];
        const [a, b] = spec.endpoints[edge];
        if (!this.applyNode(a, force) || !this.applyNode(b, force)) return this.toDead();
        for (const x of [a, b]) {
          const g = spec.gateOf[x];
          if (g >= 0 && !this.applyGate(g, force)) return this.toDead();
        }
        const [fa, fb] = spec.facesOfEdge[edge];
        if (!dsu.relate(fa, fb, state[edge] === ON ? 1 : 0, merged)) return this.toDead();
        if (state[edge] === ON) {
          const wasOpen = this.closable();
          const pathEnds = loops.add(a, b, spec.mark);
          if (pathEnds) ends.push(pathEnds[0]);
          if (wasOpen && !this.closable()) recheckAll = true;
        }
        while (merged.length > 0) {
          for (const e of spec.edgesOfFace[merged.pop()!]) {
            if (state[e] !== UNDECIDED) continue;
            const [ga, gb] = spec.facesOfEdge[e];
            const rel = dsu.related(ga, gb);
            if (rel >= 0 && !force(e, rel === 1 ? ON : OFF)) return this.toDead();
          }
        }
      }
      if (!this.applyLoopRule(ends, recheckAll, force)) return this.toDead();
      ends.length = 0;
      recheckAll = false;
      if (qi < queue.length) continue;
      if (!this.applyReach(force)) return this.toDead();
      if (qi < queue.length) continue;
      if (!this.applyZoneParity(force)) return this.toDead();
      if (qi < queue.length) continue;
      if (!this.applyOrder(force)) return this.toDead();
      if (qi < queue.length) continue;
      const required = (x: number) => x === spec.start || loops.degree[x] > 0;
      return isConnectable(spec, state, required) ? this : this.toDead();
    }
  }

  /** Closing the current path would finish the loop: it is the only path and touches all. */
  private closable(): boolean {
    return this.loops.paths === 1 && this.loops.touched === this.spec.markCount;
  }

  /**
   * The single-loop rule. A closed cycle must be the whole answer: dead unless it is the
   * only path and touches the start and every gate, and then every other edge is OFF.
   * Otherwise an edge joining the two ends of a path is OFF unless closing would finish.
   * (`touched` counts marked cells — the start and gate cells — and the gate rule lets a
   * path touch at most one cell per gate, so touching them all means start + every gate.)
   */
  private applyLoopRule(ends: number[], all: boolean, force: (e: number, v: number) => boolean): boolean {
    const { spec, state, loops } = this;
    if (loops.closed) {
      if (!this.closableClosed()) return false;
      for (let e = 0; e < spec.edgeCount; e++) if (state[e] === UNDECIDED && !force(e, OFF)) return false;
      return true;
    }
    if (this.closable()) return true;
    return forbidClosing(spec, state, loops, ends, all, force);
  }

  /** A closed loop is complete: one component, through the start and one cell of each gate. */
  private closableClosed(): boolean {
    const { spec, loops } = this;
    if (loops.paths !== 1 || loops.degree[spec.start] !== 2) return false;
    let gatesOn = 0;
    for (const cells of spec.gateCells) if (cells.some((x) => loops.degree[x] > 0)) gatesOn++;
    return gatesOn === spec.gateCells.length;
  }

  /** A cell's degree is 0 or 2; the start's is 2. Returns false on contradiction. */
  private applyNode(node: number, force: (e: number, v: number) => boolean): boolean {
    const { state, spec } = this;
    const incident = spec.edgesOfNode[node];
    let on = 0;
    let undecided = 0;
    for (const e of incident) {
      if (state[e] === ON) on++;
      else if (state[e] === UNDECIDED) undecided++;
    }
    if (on > 2) return false;
    if (on === 2) {
      for (const e of incident) if (state[e] === UNDECIDED && !force(e, OFF)) return false;
      return true;
    }
    const need = on === 1 || node === spec.start;
    if (need) {
      if (on + undecided < 2) return false;
      if (on + undecided === 2) for (const e of incident) if (state[e] === UNDECIDED && !force(e, ON)) return false;
    } else if (undecided === 1) {
      // on === 0: a lone undecided edge could only give degree 1.
      for (const e of incident) if (state[e] === UNDECIDED && !force(e, OFF)) return false;
    }
    return true;
  }

  /** Exactly one cell of gate `g` is on the loop. */
  private applyGate(g: number, force: (e: number, v: number) => boolean): boolean {
    const { spec, state } = this;
    const cells = spec.gateCells[g];
    let visited = -1;
    let open = -1;
    let openCount = 0;
    for (const x of cells) {
      let on = 0;
      let off = 0;
      for (const e of spec.edgesOfNode[x]) {
        if (state[e] === ON) on++;
        else if (state[e] === OFF) off++;
      }
      if (on > 0) {
        if (visited >= 0) return false;
        visited = x;
      }
      // Two crossing edges remain (the others are along the gate, so OFF).
      if (spec.edgesOfNode[x].length - off >= 2) {
        open = x;
        openCount++;
      }
    }
    if (visited >= 0) {
      for (const x of cells) {
        if (x === visited) continue;
        for (const e of spec.edgesOfNode[x]) if (state[e] === UNDECIDED && !force(e, OFF)) return false;
      }
      return true;
    }
    if (openCount === 0) return false;
    if (openCount === 1) {
      for (const e of spec.edgesOfNode[open]) if (state[e] === UNDECIDED && !force(e, ON)) return false;
    }
    return true;
  }

  /**
   * Every ON edge is on the loop through the start, so an edge outside the start's
   * component of not-OFF edges is OFF; and each gate needs a cell in that component.
   */
  private applyReach(force: (e: number, v: number) => boolean): boolean {
    const { spec, state } = this;
    const seen = new Uint8Array(spec.nodeCount);
    const stack = [spec.start];
    seen[spec.start] = 1;
    while (stack.length) {
      const x = stack.pop()!;
      for (const e of spec.edgesOfNode[x]) {
        if (state[e] === OFF) continue;
        const [a, b] = spec.endpoints[e];
        const y = a === x ? b : a;
        if (!seen[y]) {
          seen[y] = 1;
          stack.push(y);
        }
      }
    }
    for (const cells of spec.gateCells) if (!cells.some((x) => seen[x])) return false;
    for (let e = 0; e < spec.edgeCount; e++) {
      if (state[e] === OFF) continue;
      const [a] = spec.endpoints[e];
      if (!seen[a] && !force(e, OFF)) return false;
    }
    return true;
  }

  /** Whether gate cell x can still be crossed: both crossing edges are not OFF. */
  private crossable(x: number): boolean {
    const { spec, state } = this;
    const edges = spec.edgesOfNode[x];
    let open = 0;
    for (const e of edges) if (state[e] !== OFF) open++;
    return open >= 2;
  }

  /** Force gate cell x off the loop. */
  private dropCell(x: number, force: (e: number, v: number) => boolean): boolean {
    for (const e of this.spec.edgesOfNode[x]) if (this.state[e] === UNDECIDED && !force(e, OFF)) return false;
    return true;
  }

  /**
   * Zone parity (see the class comment). Zones are the components of the cells off every
   * gate over not-OFF edges. A gate's contribution to a zone is how many sides of its
   * crossing cell lie in it, mod 2; a gate whose open cells all agree contributes that,
   * and a zone with exactly one disagreeing gate keeps only the cells that make it even.
   * A side on another gate's cell (two gates crossed back to back) is not in any zone, so
   * the zone across from it is exempt, which keeps the rule sound.
   */
  private applyZoneParity(force: (e: number, v: number) => boolean): boolean {
    const { spec, state } = this;
    const n = spec.nodeCount;
    const zone = new Int32Array(n).fill(-1);
    let zones = 0;
    const stack: number[] = [];
    for (let x0 = 0; x0 < n; x0++) {
      if (zone[x0] >= 0 || spec.gateOf[x0] !== -1) continue;
      zone[x0] = zones;
      stack.push(x0);
      while (stack.length) {
        const x = stack.pop()!;
        for (const e of spec.edgesOfNode[x]) {
          if (state[e] === OFF) continue;
          const [a, b] = spec.endpoints[e];
          const y = a === x ? b : a;
          if (zone[y] < 0 && spec.gateOf[y] === -1) {
            zone[y] = zones;
            stack.push(y);
          }
        }
      }
      zones++;
    }
    const exempt = new Uint8Array(zones);
    const fixed = new Uint8Array(zones);
    const varCount = new Int32Array(zones);
    const varGate = new Int32Array(zones).fill(-1);
    const sideZone = (x: number, k: number) => {
      const y = spec.sides[2 * x + k];
      return y >= 0 ? zone[y] : -1;
    };
    // Per gate: its open cells, and the zones whose parity they disagree on.
    const touched: number[] = [];
    const parity = new Int8Array(zones).fill(-1);
    const mixed = new Uint8Array(zones);
    for (let g = 0; g < spec.gateCells.length; g++) {
      touched.length = 0;
      let options = 0;
      for (const x of spec.gateCells[g]) {
        if (!this.crossable(x)) continue;
        options++;
        for (let k = 0; k < 2; k++) {
          const y = spec.sides[2 * x + k];
          if (y >= 0 && zone[y] < 0) {
            const other = sideZone(x, 1 - k);
            if (other >= 0) exempt[other] = 1;
          }
        }
      }
      if (options === 0) return false;
      // Each open cell's contribution to each zone either of its sides lies in.
      const cells = spec.gateCells[g].filter((x) => this.crossable(x));
      for (const x of cells) {
        for (let k = 0; k < 2; k++) {
          const z = sideZone(x, k);
          if (z >= 0 && parity[z] === -1 && !mixed[z]) {
            touched.push(z);
            parity[z] = -2; // seen
          }
        }
      }
      for (const z of touched) {
        let p = -1;
        let agree = true;
        for (const x of cells) {
          const c = ((sideZone(x, 0) === z ? 1 : 0) + (sideZone(x, 1) === z ? 1 : 0)) & 1;
          if (p === -1) p = c;
          else if (p !== c) agree = false;
        }
        if (agree) fixed[z] ^= p;
        else {
          varCount[z]++;
          varGate[z] = g;
        }
        parity[z] = -1;
      }
    }
    for (let z = 0; z < zones; z++) {
      if (exempt[z]) continue;
      if (varCount[z] === 0) {
        if (fixed[z]) return false;
      } else if (varCount[z] === 1) {
        for (const x of spec.gateCells[varGate[z]]) {
          if (!this.crossable(x)) continue;
          const c = ((sideZone(x, 0) === z ? 1 : 0) + (sideZone(x, 1) === z ? 1 : 0)) & 1;
          if ((fixed[z] ^ c) === 1 && !this.dropCell(x, force)) return false;
        }
      }
    }
    return true;
  }

  // -- crossing order -----------------------------------------------------------

  /**
   * Walk the start's path out along one arm: the cells after the start, in order, up to
   * the path's end (or back to the start when the loop is closed, which it leaves out).
   */
  private walkArm(first: number): number[] {
    const { spec, state } = this;
    const out: number[] = [];
    let prev = spec.start;
    let cur = first;
    while (cur !== spec.start) {
      out.push(cur);
      let next = -1;
      for (const e of spec.edgesOfNode[cur]) {
        if (state[e] !== ON) continue;
        const [a, b] = spec.endpoints[e];
        const y = a === cur ? b : a;
        if (y !== prev) {
          next = y;
          break;
        }
      }
      if (next < 0) break;
      prev = cur;
      cur = next;
    }
    return out;
  }

  /** The start's ON neighbours, in edge order. */
  private startNeighbours(): number[] {
    const { spec, state } = this;
    const out: number[] = [];
    for (const e of spec.edgesOfNode[spec.start]) {
      if (state[e] !== ON) continue;
      const [a, b] = spec.endpoints[e];
      out.push(a === spec.start ? b : a);
    }
    return out;
  }

  /** The far ends of the start's two arms (for branching). */
  private armEnds(): number[] {
    const out: number[] = [];
    for (const n of this.startNeighbours()) {
      const arm = this.walkArm(n);
      if (arm.length) out.push(arm[arm.length - 1]);
    }
    return out;
  }

  /** The gates an arm crosses, in order (every visit to a gate cell is a crossing). */
  private armGates(arm: number[]): number[] {
    const out: number[] = [];
    for (const x of arm) {
      const g = this.spec.gateOf[x];
      if (g >= 0) out.push(g);
    }
    return out;
  }

  /**
   * The crossing-order rule. The completion rule lists the gates entered along the loop
   * from the start, the start's own gate (if any) last, and accepts that list or its
   * reverse. So with arms X and Y out of the start and `s` = 1 when the start is on a
   * gate, either X's k-th gate is at position k, Y's k-th at N-s-k+1 and the start's at
   * N; or X's k-th at N-k+1, Y's k-th at s+k and the start's at 1. Each labelling of the
   * arms is a hypothesis; one whose walked gates contradict a number is out.
   *
   * With the start off every gate, a surviving hypothesis also bounds what is left: the
   * loop between the arms' ends crosses the gates at positions kX+1 .. N-kY in order, so
   * an uncrossed gate numbered p needs a crossable cell with one side within p-kX-1
   * crossings of X's end and the other within N-kY-p of Y's end (fewest crossings over
   * not-OFF edges, off the cells the arms already use: a lower bound); a free gate's two
   * sides must together be within the stretch's other N-kX-kY-1 crossings. A
   * hypothesis with a gate left no such cell is out; a cell no surviving hypothesis allows is
   * forced off the loop. Before the start has lines both ends are the start, which keeps
   * gates 1 and N on the start's own gate-free zone.
   */
  private applyOrder(force: (e: number, v: number) => boolean): boolean {
    const { spec, loops } = this;
    const N = spec.gateCells.length;
    const nbrs = this.startNeighbours();
    const closedLoop = loops.closed && loops.degree[spec.start] === 2;
    const cellsA = nbrs.length > 0 ? this.walkArm(nbrs[0]) : [];
    const cellsB = nbrs.length > 1 && !closedLoop ? this.walkArm(nbrs[1]) : [];
    const armA = this.armGates(cellsA);
    const armB = this.armGates(cellsB);
    const sg = spec.gateOf[spec.start];
    const s = sg >= 0 ? 1 : 0;
    if (armA.length + armB.length + s > N) return false;

    const fits = (g: number, p: number) => {
      if (p < 1 || p > N) return false;
      const num = spec.gateNumber[g];
      if (num > 0 && num !== p) return false;
      const owner = spec.gateAt[p];
      return owner < 0 || owner === g;
    };
    const walkOk = (x: number[], y: number[], startFirst: boolean): boolean => {
      if (s && !fits(sg, startFirst ? 1 : N)) return false;
      for (let k = 0; k < x.length; k++) if (!fits(x[k], startFirst ? N - k : k + 1)) return false;
      for (let k = 0; k < y.length; k++) if (!fits(y[k], startFirst ? s + k + 1 : N - s - k)) return false;
      return true;
    };
    if (s || closedLoop) {
      return walkOk(armA, armB, false) || walkOk(armA, armB, true) || walkOk(armB, armA, false) || walkOk(armB, armA, true);
    }

    // s = 0: the hypotheses are "A ascends from 1, B descends from N" and its mirror.
    const endA = cellsA.length ? cellsA[cellsA.length - 1] : spec.start;
    const endB = cellsB.length ? cellsB[cellsB.length - 1] : spec.start;
    const blocked = new Uint8Array(spec.nodeCount);
    if (cellsA.length || cellsB.length) blocked[spec.start] = 1;
    for (const x of cellsA) blocked[x] = 1;
    for (const x of cellsB) blocked[x] = 1;
    blocked[endA] = blocked[endB] = 0;
    const distA = this.crossings(endA, blocked);
    const distB = endB === endA ? distA : this.crossings(endB, blocked);
    const crossed = new Uint8Array(N);
    for (const g of armA) crossed[g] = 1;
    for (const g of armB) crossed[g] = 1;

    // allowed[x]: some surviving hypothesis lets gate cell x be crossed.
    const allowed = new Uint8Array(spec.nodeCount);
    let alive = 0;
    const hyp = (x: number[], dX: Int32Array, y: number[], dY: Int32Array) => {
      if (!walkOk(x, y, false)) return;
      const kX = x.length;
      const kY = y.length;
      const ok: number[] = [];
      const rest = N - kX - kY; // gates the stretch between the arm ends crosses
      for (let g = 0; g < N; g++) {
        if (crossed[g]) continue;
        const p = spec.gateNumber[g];
        // A free gate goes anywhere in the stretch: before it at most rest-1 others.
        const before = p ? p - kX - 1 : rest - 1;
        const after = p ? N - kY - p : rest - 1;
        let any = false;
        for (const c of spec.gateCells[g]) {
          if (!this.crossable(c)) continue;
          const s0 = spec.sides[2 * c];
          const s1 = spec.sides[2 * c + 1];
          if (s0 < 0 || s1 < 0) continue;
          const fine = p
            ? (dX[s0] <= before && dY[s1] <= after) || (dX[s1] <= before && dY[s0] <= after)
            : Math.min(dX[s0] + dY[s1], dX[s1] + dY[s0]) <= rest - 1;
          if (fine) {
            ok.push(c);
            any = true;
          }
        }
        if (!any) return;
      }
      const chained = this.chainNumbered(x, endOf(x), dX, y, endOf(y), dY, crossed, blocked);
      if (!chained) return;
      alive++;
      for (const c of ok) if (spec.gateNumber[spec.gateOf[c]] === 0 || chained[c]) allowed[c] = 1;
    };
    const endOf = (arm: number[]) => (arm === armA ? endA : endB);
    hyp(armA, distA, armB, distB);
    // With no lines at the start yet the two labellings are the same.
    if (cellsA.length || cellsB.length) hyp(armB, distB, armA, distA);
    if (alive === 0) return false;
    for (let g = 0; g < N; g++) {
      if (crossed[g]) continue;
      for (const c of spec.gateCells[g]) {
        if (this.crossable(c) && !allowed[c] && !this.dropCell(c, force)) return false;
      }
    }
    return true;
  }

  /**
   * The numbered gates the stretch between the arm ends still has to cross, chained in
   * order: X's end (position kX), each such gate by number, Y's end (N-kY+1). Between
   * consecutive anchors at positions p < q the loop crosses q-p-1 other gates, so a gate's
   * crossing (a cell and which side it is entered from) needs its entry side within that
   * many crossings of some surviving crossing of the anchor before, and its exit side
   * within the next gap of one of the anchor after. (Two numbered gates side by side are
   * crossed back to back: the first's exit side is the second's cell.) One forward and one backward pass of
   * multi-source distances. Returns the gate cells some surviving crossing uses, or null
   * when an anchor is left with none (the hypothesis is out).
   */
  private chainNumbered(
    x: number[], endX: number, dX: Int32Array,
    y: number[], endY: number, dY: Int32Array,
    crossed: Uint8Array, blocked: Uint8Array,
  ): Uint8Array | null {
    const { spec } = this;
    const N = spec.gateCells.length;
    const kX = x.length;
    const kY = y.length;
    const posY = N - kY + 1;
    const anchors: number[] = [];
    for (let p = kX + 1; p < posY; p++) {
      const g = spec.gateAt[p];
      if (g >= 0 && !crossed[g]) anchors.push(g);
    }
    // Crossings per anchor: [cell, entry side, exit side].
    const states: number[][][] = anchors.map((g) => {
      const out: number[][] = [];
      for (const c of spec.gateCells[g]) {
        if (!this.crossable(c)) continue;
        const s0 = spec.sides[2 * c];
        const s1 = spec.sides[2 * c + 1];
        if (s0 < 0 || s1 < 0) continue;
        out.push([c, s0, s1], [c, s1, s0]);
      }
      return out;
    });
    const cost = (c: number) => (spec.gateOf[c] === -1 ? 0 : 1);
    // An arm end's own gate is already among the arm's crossings.
    const own = (c: number) => (c !== spec.start && spec.gateOf[c] !== -1 ? 1 : 0);

    // Back to back: the previous anchor's exit side is this crossing's own cell, and its
    // cell this crossing's entry side, with no crossing between.
    const follows = (prev: number[][] | undefined, c: number, entry: number) =>
      prev !== undefined && prev.some(([pc, , pexit]) => pc === entry && pexit === c);
    const precedes = (next: number[][] | undefined, c: number, exit: number) =>
      next !== undefined && next.some(([nc, nentry]) => nc === exit && nentry === c);

    let dist = dX;
    let pos = kX;
    for (let i = 0; i < anchors.length; i++) {
      const p = spec.gateNumber[anchors[i]];
      const gap = p - pos - 1;
      states[i] = states[i].filter(([c, entry]) => dist[entry] <= gap || (gap === 0 && follows(states[i - 1], c, entry)));
      if (states[i].length === 0) return null;
      dist = this.crossingsFrom(states[i].map(([, , exit]) => exit), cost, blocked);
      pos = p;
    }
    if (dist[endY] - own(endY) > posY - pos - 1) return null;

    dist = dY;
    pos = posY;
    for (let i = anchors.length - 1; i >= 0; i--) {
      const p = spec.gateNumber[anchors[i]];
      const gap = pos - p - 1;
      states[i] = states[i].filter(([c, , exit]) => dist[exit] <= gap || (gap === 0 && precedes(states[i + 1], c, exit)));
      if (states[i].length === 0) return null;
      dist = this.crossingsFrom(states[i].map(([, entry]) => entry), cost, blocked);
      pos = p;
    }
    if (dist[endX] - own(endX) > pos - kX - 1) return null;

    const used = new Uint8Array(spec.nodeCount);
    for (const list of states) for (const [c] of list) used[c] = 1;
    return used;
  }

  /**
   * Fewest gate crossings from `from` to every cell over not-OFF edges, never through a
   * `blocked` cell: a 0-1 BFS where stepping onto a gate cell costs one.
   */
  private crossings(from: number, blocked: Uint8Array): Int32Array {
    return this.crossingsFrom([from], () => 0, blocked);
  }

  /** {@link crossings} from several cells at once, each starting at `seed(cell)`. */
  private crossingsFrom(from: number[], seed: (c: number) => number, blocked: Uint8Array): Int32Array {
    const { spec, state } = this;
    const n = spec.nodeCount;
    const dist = new Int32Array(n).fill(1 << 29);
    const deque = new Int32Array(2 * n + 2 + 2 * from.length);
    let head = n + 1 + from.length;
    let tail = head;
    for (const c of from) {
      if (blocked[c]) continue;
      const d = seed(c);
      if (d >= dist[c]) continue;
      dist[c] = d;
      if (d === 0) deque[--head] = c;
      else deque[tail++] = c;
    }
    while (head < tail) {
      const x = deque[head++];
      for (const e of spec.edgesOfNode[x]) {
        if (state[e] === OFF) continue;
        const [a, b] = spec.endpoints[e];
        const y = a === x ? b : a;
        if (blocked[y]) continue;
        const w = spec.gateOf[y] === -1 ? 0 : 1;
        const d = dist[x] + w;
        if (d >= dist[y]) continue;
        dist[y] = d;
        if (w === 0) deque[--head] = y;
        else deque[tail++] = y;
      }
    }
    return dist;
  }

  /** Leaf check on a closed loop: the player's completion rule, gate order included. */
  private crossingOrderOk(): boolean {
    const { spec } = this;
    if (this.loops.degree[spec.start] !== 2) return false;
    const nbrs = this.startNeighbours();
    const order = this.armGates(this.walkArm(nbrs[0]));
    if (spec.gateOf[spec.start] >= 0) order.push(spec.gateOf[spec.start]);
    const N = spec.gateCells.length;
    if (order.length !== N || new Set(order).size !== N) return false;
    const inOrder = (o: number[]) => o.every((g, i) => spec.gateNumber[g] === 0 || spec.gateNumber[g] === i + 1);
    return inOrder(order) || inOrder([...order].reverse());
  }
}
