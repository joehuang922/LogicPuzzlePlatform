import { Branch, ConstraintModel } from "../../types";
import { Lattice, Paths, UNDECIDED, OFF, ON, buildLattice, edgeGrids, forbidClosing } from "../loop/lattice";

/** Canonical Number Link: 0 empty, n > 0 an endpoint; each value appears exactly twice. */
export interface NumberLinkCanon {
  cells: number[][];
}

/** The answer's shape: path segments between cell centres. */
export interface NumberLinkSolution {
  edges: { h: number[][]; v: number[][] };
}

interface Spec {
  lat: Lattice;
  /** Number of pairs (colours) and 32-bit words per colour set. */
  pairs: number;
  words: number;
  /** Per cell: its colour when it is an endpoint, else -1. */
  endpointColour: Int32Array;
  /** Per colour: its two endpoint cells. */
  ends: [number, number][];
  /** A value not appearing exactly twice: no solution. */
  malformed: boolean;
  /** `Paths.add`'s visit marks, unused here (all zero). */
  noMarks: Uint8Array;
}

function buildSpec(canon: NumberLinkCanon): Spec {
  const rows = canon.cells.length;
  const cols = canon.cells[0]?.length ?? 0;
  const lat = buildLattice(rows, cols);
  const where = new Map<number, number[]>();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = canon.cells[r][c];
      if (v > 0) where.set(v, [...(where.get(v) ?? []), r * cols + c]);
    }
  }
  const endpointColour = new Int32Array(rows * cols).fill(-1);
  const ends: [number, number][] = [];
  let malformed = false;
  for (const cells of where.values()) {
    if (cells.length !== 2) {
      malformed = true;
      continue;
    }
    cells.forEach((x) => (endpointColour[x] = ends.length));
    ends.push([cells[0], cells[1]]);
  }
  if (ends.length === 0) malformed = true;
  const words = Math.max(1, Math.ceil(ends.length / 32));
  return { lat, pairs: ends.length, words, endpointColour, ends, malformed, noMarks: new Uint8Array(rows * cols) };
}

/**
 * Native CSP solver for Number Link (puzzle type 17), Nikoli rules: every cell is on a
 * path. Variables are the edges between adjacent cells (ON / OFF), with a colour set per
 * cell (which pairs' path may pass through it). Propagation:
 *
 *  - Degree: an endpoint has exactly one ON edge, every other cell exactly two.
 *  - Colour: an ON edge makes both cells' sets their intersection; an edge between
 *    cells with no colour in common is OFF.
 *  - No loops: the ON edges form simple paths (shared `Paths` tracking); an edge that
 *    would close one into a cycle is OFF.
 *  - Simple paths: a pair's path is a simple path between its ends through cells that
 *    still allow its colour, so a cell on no such path drops the colour (see
 *    `onSimplePath`). This is what kills a dead pocket: cells behind a one-cell neck
 *    with no number inside can't be filled, since a path can't go in and back out.
 *
 * None of the "unique puzzle" shortcuts (no U-turns, no 2x2 of one path) are used:
 * they assume what the gate has to prove. Failed-literal probing over the edges runs at
 * construction; branching extends the open path end with the fewest choices.
 *
 * This model alone only proves small boards in time (a 10x10 can take seconds, 15x15s
 * don't finish): Number Link forces little before guessing, and backtracking re-explores
 * the same dead ends. The gate uses it for its root deductions and then the SAT encoding
 * in `sat.ts`, whose clause learning doesn't.
 */
export class NumberLinkModel implements ConstraintModel<NumberLinkSolution> {
  private constructor(
    private readonly spec: Spec,
    private readonly state: Int8Array, // per edge
    private readonly colours: Uint32Array, // per cell, `words` words
    private readonly paths: Paths,
    private readonly dead: boolean
  ) {}

  /**
   * `probeUntil` (a `Date.now()` instant) stops the root probing early, keeping what it
   * has deduced so far: probing only narrows the search, and on a 25x25 with 27 pairs it
   * alone ran ~10 s (more on Lambda), past the gate's whole budget.
   */
  static fromCanon(canon: NumberLinkCanon, probeUntil?: number): NumberLinkModel {
    const spec = buildSpec(canon);
    const { lat, words } = spec;
    const state = new Int8Array(lat.edgeCount).fill(UNDECIDED);
    const colours = new Uint32Array(lat.nodeCount * words);
    for (let x = 0; x < lat.nodeCount; x++) {
      const k = spec.endpointColour[x];
      if (k >= 0) colours[x * words + (k >> 5)] = 1 << (k & 31);
      else for (let p = 0; p < spec.pairs; p++) colours[x * words + (p >> 5)] |= 1 << (p & 31);
    }
    const m = new NumberLinkModel(spec, state, colours, Paths.create(lat.nodeCount), spec.malformed);
    if (m.dead) return m;
    return m.run([], Array.from({ length: lat.nodeCount }, (_, x) => x)).probe(probeUntil);
  }

  isDead(): boolean {
    return this.dead;
  }

  isSolved(): boolean {
    return !this.dead && this.state.every((s) => s !== UNDECIDED);
  }

  selectBranch(): Branch | null {
    return this.extendBranch();
  }

  /** `id` is an open end and `value` the edge it takes, or (negative id) a plain edge. */
  assign(id: number, value: number): ConstraintModel<NumberLinkSolution> {
    return this.extend(id, value);
  }

  /**
   * The root deductions, for the SAT encoding: decided edges, and per cell the colours
   * (pairs) whose path may still pass through it.
   */
  rootFacts(): { lattice: Lattice; edges: Int8Array; colours: (x: number) => number[]; ends: [number, number][]; dead: boolean } {
    const { lat, words, pairs, ends } = this.spec;
    return {
      lattice: lat,
      edges: this.state,
      colours: (x) => {
        const out: number[] = [];
        for (let p = 0; p < pairs; p++) if (this.colours[x * words + (p >> 5)] & (1 << (p & 31))) out.push(p);
        return out;
      },
      ends,
      dead: this.dead,
    };
  }

  /**
   * Path-extension branching: an open path end (an endpoint without its edge, or a path
   * cell with one ON edge) takes exactly one more edge, so "which one" partitions the
   * solutions. Picks the end with the fewest choices. Branch id is the cell; each
   * candidate is an edge to turn ON.
   */
  private extendBranch(): Branch | null {
    const { lat, endpointColour } = this.spec;
    let best = -1;
    let bestOpts: number[] = [];
    let fallback = -1;
    for (let x = 0; x < lat.nodeCount; x++) {
      const need = endpointColour[x] >= 0 ? 1 : 2;
      let on = 0;
      const opts: number[] = [];
      for (const e of lat.edgesOfNode[x]) {
        if (this.state[e] === ON) on++;
        else if (this.state[e] === UNDECIDED) opts.push(e);
      }
      if (opts.length === 0) continue;
      if (fallback < 0) fallback = x;
      if (on === need - 1 && (best < 0 || opts.length < bestOpts.length)) {
        best = x;
        bestOpts = opts;
        if (opts.length === 2) break;
      }
    }
    if (best >= 0) return { id: best, candidates: bestOpts };
    if (fallback < 0) return null;
    // No open end (only untouched non-endpoint cells left): it takes two edges; branch on
    // one of them being ON as a plain edge choice, encoded as a negative id.
    const e = this.spec.lat.edgesOfNode[fallback].find((f) => this.state[f] === UNDECIDED)!;
    return { id: -1 - e, candidates: [ON, OFF] };
  }

  private extend(id: number, value: number): NumberLinkModel {
    if (id < 0) return this.withEdge(-1 - id, value);
    return this.withEdge(value, ON);
  }

  solution(): NumberLinkSolution {
    return { edges: edgeGrids(this.spec.lat, this.state) };
  }

  // -- propagation ------------------------------------------------------------

  private copy(): NumberLinkModel {
    return new NumberLinkModel(this.spec, Int8Array.from(this.state), Uint32Array.from(this.colours), this.paths.clone(), false);
  }

  private toDead(): NumberLinkModel {
    return new NumberLinkModel(this.spec, this.state, this.colours, this.paths, true);
  }

  /** A copy with edge e set to v, propagated. */
  private withEdge(e: number, v: number): NumberLinkModel {
    if (this.state[e] !== UNDECIDED) return this.state[e] === v ? this : this.toDead();
    return this.copy().run([[e, v]], []);
  }

  /**
   * Apply the forced edges, then run the local rules from the queued cells to a fixpoint,
   * then reachability, repeating until nothing changes. Mutates this model.
   */
  private run(edges: [number, number][], cells: number[]): NumberLinkModel {
    const { lat, words, pairs } = this.spec;
    const { state, colours } = this;
    const queued = new Uint8Array(lat.nodeCount);
    const cellQ: number[] = [];
    const pushCell = (x: number) => {
      if (!queued[x]) {
        queued[x] = 1;
        cellQ.push(x);
      }
    };
    cells.forEach(pushCell);
    const pending: [number, number][] = [...edges];

    const set = (e: number, v: number): boolean => {
      if (state[e] !== UNDECIDED) return state[e] === v;
      pending.push([e, v]);
      state[e] = v; // claim now; applied (paths, colours) when popped
      return true;
    };
    const applied = new Uint8Array(lat.edgeCount);

    /** Make a's and b's colour sets their intersection. False when it's empty. */
    const unify = (a: number, b: number): boolean => {
      let any = 0;
      let changedA = false;
      let changedB = false;
      for (let w = 0; w < words; w++) {
        const ca = colours[a * words + w];
        const cb = colours[b * words + w];
        const both = (ca & cb) >>> 0; // unsigned like the array, or bit 31 never compares equal
        any |= both;
        if (both !== ca) changedA = true;
        if (both !== cb) changedB = true;
        colours[a * words + w] = both;
        colours[b * words + w] = both;
      }
      if (changedA) pushCell(a);
      if (changedB) pushCell(b);
      return any !== 0;
    };
    const share = (a: number, b: number): boolean => {
      for (let w = 0; w < words; w++) if (colours[a * words + w] & colours[b * words + w]) return true;
      return false;
    };

    for (;;) {
      while (pending.length > 0 || cellQ.length > 0) {
        if (pending.length > 0) {
          const [e, v] = pending.pop()!;
          if (state[e] === UNDECIDED) state[e] = v;
          if (applied[e]) continue;
          applied[e] = 1;
          const [a, b] = lat.endpoints[e];
          pushCell(a);
          pushCell(b);
          if (v !== ON) continue;
          const pathEnds = this.paths.add(a, b, this.spec.noMarks);
          if (!pathEnds) return this.toDead();
          if (!unify(a, b)) return this.toDead();
          if (!forbidClosing(lat, state, this.paths, pathEnds, false, (f, fv) => set(f, fv))) return this.toDead();
          continue;
        }
        const x = cellQ.pop()!;
        queued[x] = 0;
        // Degree.
        const need = this.spec.endpointColour[x] >= 0 ? 1 : 2;
        let on = 0;
        let und = 0;
        for (const e of lat.edgesOfNode[x]) {
          if (state[e] === ON) on++;
          else if (state[e] === UNDECIDED) und++;
        }
        if (on > need || on + und < need) return this.toDead();
        if (und > 0 && (on === need || on + und === need)) {
          const v = on === need ? OFF : ON;
          for (const e of lat.edgesOfNode[x]) if (state[e] === UNDECIDED && !set(e, v)) return this.toDead();
        }
        // Colour: no common colour -> OFF; ON edges keep sets equal.
        let empty = true;
        for (let w = 0; w < words; w++) if (colours[x * words + w]) empty = false;
        if (empty) return this.toDead();
        for (const e of lat.edgesOfNode[x]) {
          const [a, b] = lat.endpoints[e];
          const y = a === x ? b : a;
          if (state[e] === UNDECIDED && !share(x, y) && !set(e, OFF)) return this.toDead();
          if (state[e] === ON && applied[e] && !unify(x, y)) return this.toDead();
        }
      }
      // Per colour: keep it only on cells of some simple path between its two ends.
      let dropped = false;
      for (let p = 0; p < pairs; p++) {
        const w = p >> 5;
        const bit = 1 << (p & 31);
        const [s, t] = this.spec.ends[p];
        const keep = onSimplePath(lat, state, (x) => (colours[x * words + w] & bit) !== 0, s, t);
        if (keep === null) return this.toDead();
        for (let x = 0; x < lat.nodeCount; x++) {
          if (!keep[x] && colours[x * words + w] & bit) {
            colours[x * words + w] &= ~bit;
            pushCell(x);
            dropped = true;
          }
        }
      }
      if (!dropped && pending.length === 0 && cellQ.length === 0) return this;
    }
  }

  /** Failed-literal probing over undecided edges, to a fixpoint or until `until`. */
  private probe(until?: number): NumberLinkModel {
    if (this.dead) return this;
    let m: NumberLinkModel = this;
    for (let changed = true; changed; ) {
      changed = false;
      for (let e = 0; e < m.state.length; e++) {
        if (m.state[e] !== UNDECIDED) continue;
        if (until !== undefined && Date.now() >= until) return m;
        for (const v of [ON, OFF]) {
          if (m.withEdge(e, v).dead) {
            m = m.withEdge(e, v === ON ? OFF : ON);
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
 * Cells on some simple s-t path in the graph of `allowed` cells joined by not-OFF edges,
 * or null when s and t aren't connected. A vertex lies on a simple s-t path exactly when
 * it is in the biconnected component holding an added s-t edge; one iterative Tarjan
 * pass with an edge stack finds that component.
 */
export function onSimplePath(
  lat: Lattice,
  state: Int8Array,
  allowed: (x: number) => boolean,
  s: number,
  t: number
): Uint8Array | null {
  const n = lat.nodeCount;
  const VIRTUAL = lat.edgeCount;
  const tin = new Int32Array(n).fill(-1);
  const low = new Int32Array(n);
  const parentEdge = new Int32Array(n).fill(-1);
  const iter = new Int32Array(n);
  const edgeStack: number[] = [];
  const keep = new Uint8Array(n);
  let found = false;
  let time = 0;
  // Neighbours of x as [edge, cell]; the virtual edge joins s and t.
  const neighbour = (x: number, i: number): [number, number] | null => {
    const edges = lat.edgesOfNode[x];
    if (i < edges.length) {
      const e = edges[i];
      if (state[e] === OFF) return [-1, -1];
      const [a, b] = lat.endpoints[e];
      const y = a === x ? b : a;
      return allowed(y) ? [e, y] : [-1, -1];
    }
    if (i === edges.length && (x === s || x === t)) return [VIRTUAL, x === s ? t : s];
    return null;
  };
  const ends = (e: number): [number, number] => (e === VIRTUAL ? [s, t] : lat.endpoints[e]);
  const stack = [s];
  tin[s] = low[s] = time++;
  while (stack.length > 0) {
    const x = stack[stack.length - 1];
    const nb = neighbour(x, iter[x]++);
    if (nb !== null) {
      const [e, y] = nb;
      if (e < 0 || e === parentEdge[x]) continue;
      if (tin[y] < 0) {
        parentEdge[y] = e;
        tin[y] = low[y] = time++;
        edgeStack.push(e);
        stack.push(y);
      } else if (tin[y] < tin[x]) {
        edgeStack.push(e);
        low[x] = Math.min(low[x], tin[y]);
      }
      continue;
    }
    stack.pop();
    const pe = parentEdge[x];
    if (pe < 0) continue;
    const [a, b] = ends(pe);
    const u = a === x ? b : a;
    low[u] = Math.min(low[u], low[x]);
    if (low[x] >= tin[u]) {
      // Pop one biconnected component, ending at the tree edge u-x.
      const comp: number[] = [];
      for (;;) {
        const e = edgeStack.pop()!;
        comp.push(e);
        if (e === pe) break;
      }
      if (!found && comp.includes(VIRTUAL)) {
        found = true;
        for (const e of comp) {
          const [p, q] = ends(e);
          keep[p] = keep[q] = 1;
        }
      }
    }
  }
  if (tin[t] < 0 || !found) return null;
  // Connected through real edges? The virtual edge alone would make {s, t} a component.
  return connectedWithoutVirtual(lat, state, allowed, s, t) ? keep : null;
}

/** s reaches t through allowed cells and not-OFF edges. */
function connectedWithoutVirtual(
  lat: Lattice,
  state: Int8Array,
  allowed: (x: number) => boolean,
  s: number,
  t: number
): boolean {
  const seen = new Uint8Array(lat.nodeCount);
  const stack = [s];
  seen[s] = 1;
  while (stack.length > 0) {
    const x = stack.pop()!;
    if (x === t) return true;
    for (const e of lat.edgesOfNode[x]) {
      if (state[e] === OFF) continue;
      const [a, b] = lat.endpoints[e];
      const y = a === x ? b : a;
      if (!seen[y] && allowed(y)) {
        seen[y] = 1;
        stack.push(y);
      }
    }
  }
  return false;
}
