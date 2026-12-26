import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { SatOptions, SatSolver, lit, exactly } from "../../sat/solver";
import { Lattice, OFF, ON, UNDECIDED, edgeGrids } from "../loop/lattice";
import { generateSwaps } from "./swaps";
import { NumberLinkCanon, NumberLinkModel, NumberLinkSolution } from "./model";

/**
 * Number Link's gate: the native model's root deductions, then a SAT encoding.
 *
 *  - One variable per undecided edge (decided ones are constants), one per (cell,
 *    colour) the root left possible.
 *  - Each cell has exactly one colour; an endpoint exactly one ON edge, every other cell
 *    exactly two (the board is full).
 *  - An ON edge makes its two cells the same colour.
 *  - Each ON edge is directed: a path leaves its first end, enters its second, and goes
 *    in once and out once at every other cell.
 *
 * That admits stray loops of one colour away from its path (a directed cycle), so they
 * are cut lazily: a model whose ON edges close a loop C gets the clause "some edge
 * leaving C is ON", true in every real solution (C holds no endpoint, so its cells' paths
 * leave it).
 *
 * Uniqueness is the hard part: find a loop-free model, block its ON edges (with degrees
 * fixed, a different solution must drop one), and show there is no other. Two things
 * make that proof shorter:
 *
 *  - Swaps (`swaps.ts`): most near-misses differ by a local swap between two answers, so
 *    the search met each dead end once per combination of them. Each swap goes down in a
 *    fixed order of the answers, and the clauses forbid every pattern that can still be
 *    swapped down. That keeps at least one answer if there is any, and a chain of swaps
 *    from any lost answer ends in a kept one: so the only kept answer is the only answer
 *    exactly when no swap leads into it, which `swapsInto` checks.
 *  - Touching: a printed answer has no path running beside itself (two neighbours on one
 *    path, not linked). The rules allow it, so it can't be ruled out up front, but the
 *    search first looks for answers without it (seconds on a 25x25, a second one settles
 *    a misread board as "multiple"), then for one with it.
 */
export function classifyNumberLink(
  canon: NumberLinkCanon,
  budget?: SearchBudget,
  satOptions?: SatOptions
): { verdict: Verdict; solution: NumberLinkSolution | null } {
  // Root probing gets a small share of the budget; the SAT search makes better use of it.
  const deadline = budget?.deadline;
  const probeUntil = deadline === undefined ? undefined : Date.now() + Math.max(0, deadline - Date.now()) * PROBE_SHARE;
  const facts = NumberLinkModel.fromCanon(canon, probeUntil).rootFacts();
  if (facts.dead) return { verdict: "none", solution: null };
  const { lattice: lat, edges, ends } = facts;
  const solver = new SatSolver(satOptions);

  // Edge variables (-1 for an edge decided at the root).
  const edgeVar = new Int32Array(lat.edgeCount).fill(-1);
  for (let e = 0; e < lat.edgeCount; e++) if (edges[e] === UNDECIDED) edgeVar[e] = solver.newVars(1);
  /** The literal "edge e is ON", or true / false for a decided edge. */
  const edgeOn = (e: number): number | boolean => (edgeVar[e] >= 0 ? lit(edgeVar[e]) : edges[e] === ON);

  // Colour variables per cell.
  const colourVar: Map<number, number>[] = [];
  for (let x = 0; x < lat.nodeCount; x++) {
    const m = new Map<number, number>();
    for (const p of facts.colours(x)) m.set(p, solver.newVars(1));
    colourVar.push(m);
    if (m.size === 0) return { verdict: "none", solution: null };
  }

  const endpoint = new Int8Array(lat.nodeCount);
  for (const [s, t] of ends) endpoint[s] = endpoint[t] = 1;
  let ok = true;
  /** Add a clause of literals and constants: true drops it, false drops the literal. */
  const clause = (parts: (number | boolean)[]) => {
    if (parts.includes(true)) return;
    ok = solver.addClause(parts.filter((q): q is number => typeof q === "number")) && ok;
  };

  for (let x = 0; x < lat.nodeCount && ok; x++) {
    const cv = [...colourVar[x].values()].map((v) => lit(v));
    ok = exactly(solver, cv, 1) && ok;
    const need = endpoint[x] ? 1 : 2;
    const open: number[] = [];
    let on = 0;
    for (const e of lat.edgesOfNode[x]) {
      const q = edgeOn(e);
      if (q === true) on++;
      else if (q !== false) open.push(q);
    }
    ok = exactly(solver, open, need - on) && ok;
  }
  for (let e = 0; e < lat.edgeCount && ok; e++) {
    if (edges[e] === OFF) continue;
    const q = edgeOn(e);
    const off = q === true ? false : (q as number) ^ 1; // "edge is OFF" as a clause part
    const [a, b] = lat.endpoints[e];
    for (const [x, y] of [[a, b], [b, a]]) {
      for (const [p, v] of colourVar[x]) {
        const w = colourVar[y].get(p);
        clause([off, lit(v, true), w === undefined ? false : lit(w)]);
      }
    }
  }
  // Direction: each ON edge is one of two arcs; a path leaves its first end, enters its
  // second, and passes every other cell (one arc in, one out). Implied by the rules above
  // plus loop-freedom, but stated it gives the solver structure to learn from: on the
  // 15x15 production boards it cut CaDiCaL's time up to 7x and ours ~2x.
  const arcs = new Map<number, [number, number]>(); // per edge: from its first cell, from its second
  const arcsIn: number[][] = Array.from({ length: lat.nodeCount }, () => []);
  const arcsOut: number[][] = Array.from({ length: lat.nodeCount }, () => []);
  for (let e = 0; e < lat.edgeCount && ok; e++) {
    if (edges[e] === OFF) continue;
    const [a, b] = lat.endpoints[e];
    const ab = lit(solver.newVars(1));
    const ba = lit(solver.newVars(1));
    arcs.set(e, [ab, ba]);
    arcsOut[a].push(ab);
    arcsIn[b].push(ab);
    arcsOut[b].push(ba);
    arcsIn[a].push(ba);
    clause([ab ^ 1, ba ^ 1]);
    const q = edgeOn(e);
    if (q === true) clause([ab, ba]);
    else {
      const on = q as number;
      clause([ab ^ 1, on]);
      clause([ba ^ 1, on]);
      clause([on ^ 1, ab, ba]);
    }
  }
  const first = new Int8Array(lat.nodeCount);
  for (const [s] of ends) first[s] = 1;
  for (let x = 0; x < lat.nodeCount && ok; x++) {
    ok = exactly(solver, arcsIn[x], first[x] ? 0 : 1) && ok;
    ok = exactly(solver, arcsOut[x], endpoint[x] && !first[x] ? 0 : 1) && ok;
  }
  const off = (e: number): number | boolean => {
    const q = edgeOn(e);
    return typeof q === "boolean" ? !q : q ^ 1;
  };
  // Forbid every swap that goes down.
  const swaps = placedSwaps(lat, canon.cells.length, canon.cells[0].length);
  for (const { on, off: isOff } of swaps) clause([...on.map(off), ...isOff.map(edgeOn)]);
  // One more, which needs the colours: a path running the same way along two sides of a
  // unit square, a>b and d>e, can run a>d and b>e instead (reversing what lies between).
  // Right edges come first in the order, so the version with them is the one forbidden.
  const squares = unitSquares(lat, canon.cells.length, canon.cells[0].length);
  for (const { top, bottom, corner, below } of squares) {
    const [e, f] = [arcs.get(top), arcs.get(bottom)];
    if (!e || !f) continue;
    for (const [p, v] of colourVar[corner]) {
      const w = colourVar[below].get(p);
      if (w === undefined) continue;
      for (const way of [0, 1]) clause([e[way] ^ 1, f[way] ^ 1, lit(v, true), lit(w, true)]);
    }
  }
  // touch: the edge is OFF and its two cells have the same colour.
  const touches: number[] = [];
  for (let e = 0; e < lat.edgeCount && ok; e++) {
    const [a, b] = lat.endpoints[e];
    if (edges[e] === ON || ![...colourVar[a].keys()].some((p) => colourVar[b].has(p))) continue;
    const touch = lit(solver.newVars(1));
    touches.push(touch);
    clause([touch ^ 1, off(e)]);
    for (const [x, y] of [[a, b], [b, a]]) {
      for (const [p, v] of colourVar[x]) {
        const w = colourVar[y].get(p);
        clause([touch ^ 1, lit(v, true), w === undefined ? false : lit(w)]);
        if (w !== undefined && x === a) clause([lit(v, true), lit(w, true), edgeOn(e), touch]);
      }
    }
  }
  if (!ok) return { verdict: "none", solution: null };

  /** Another answer satisfying `assumptions`, or null: solve until a model has no loops. */
  const next = (assumptions: number[] = []): Int8Array | null => {
    for (;;) {
      if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(solver.conflicts);
      if (!solver.solve(deadline, assumptions)) return null;
      const state = Int8Array.from(edges, (s, e) => (edgeVar[e] >= 0 ? (solver.value(edgeVar[e]) ? ON : OFF) : s));
      const loops = closedLoops(lat, state, endpoint);
      if (loops.length === 0) {
        // Any further answer drops one of these ON edges (root-decided ones can't move).
        clause(Array.from(state, (s, e) => (s === ON ? off(e) : false)));
        return state;
      }
      for (const cells of loops) {
        const inside = new Set(cells);
        const leaving: (number | boolean)[] = [];
        for (const x of cells) {
          for (const e of lat.edgesOfNode[x]) {
            const [a, b] = lat.endpoints[e];
            if (!inside.has(a === x ? b : a)) leaving.push(edgeOn(e));
          }
        }
        clause(leaving);
      }
    }
  };

  /** Does some swap turn another answer into this one? Those answers were forbidden. */
  const swapsInto = (state: Int8Array): boolean => {
    const undo = (on: number[], turnsOn: number[], stays: number[]): boolean => {
      if (on.some((e) => state[e] === ON) || turnsOn.some((e) => state[e] !== ON) || stays.some((e) => state[e] !== ON)) return false;
      const other = Int8Array.from(state);
      for (const e of on) other[e] = ON;
      for (const e of turnsOn) other[e] = OFF;
      return linksPairs(lat, other, ends);
    };
    return (
      swaps.some(({ on, loopOn, turnsOn }) => undo(on.slice(0, loopOn), turnsOn, on.slice(loopOn))) ||
      squares.some(({ top, bottom, left, right }) => undo([top, bottom], [left, right], []))
    );
  };

  try {
    const noTouch = touches.map((t) => t ^ 1);
    let answer = next(noTouch);
    if (answer && next(noTouch)) return { verdict: "multiple", solution: null };
    clause(touches);
    answer ??= next();
    if (!answer) return { verdict: "none", solution: null };
    if (swapsInto(answer) || next()) return { verdict: "multiple", solution: null };
    return { verdict: "unique", solution: { edges: edgeGrids(lat, answer) } };
  } catch (err) {
    if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
    throw err;
  }
}

/** Root probing's share of the budget: the SAT search needs the rest. */
const PROBE_SHARE = 0.03;

/** Swap loops up to 12 edges and 9 ON edges (10 / 7 and 14 / 10 did about as well). */
const SWAPS = generateSwaps(12, 9);

/** The edge from cell (r, c) right (0) or down (1), or -1 when it leaves the board. */
function edgeFinder(lat: Lattice, rows: number, cols: number): (r: number, c: number, down: number) => number {
  const byCell = new Int32Array(lat.nodeCount * 2).fill(-1);
  lat.endpoints.forEach(([a, b], e) => {
    const x = Math.min(a, b);
    const down = Math.floor(a / cols) === Math.floor(b / cols) ? 0 : 1;
    byCell[2 * x + down] = e;
  });
  return (r, c, down) => (r < 0 || c < 0 || r >= rows || c >= cols ? -1 : byCell[2 * (r * cols + c) + down]);
}

/** Every swap at every place it fits, as edges. */
function placedSwaps(lat: Lattice, rows: number, cols: number) {
  const edgeAt = edgeFinder(lat, rows, cols);
  const out: { on: number[]; off: number[]; loopOn: number; turnsOn: number[] }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      for (const s of SWAPS) {
        const [on, off, turnsOn] = [s.on, s.off, s.turnsOn].map((es) => es.map(([dr, dc, down]) => edgeAt(r + dr, c + dc, down)));
        if (on.includes(-1) || turnsOn.includes(-1)) continue;
        out.push({ on, off, loopOn: s.loopOn, turnsOn });
      }
    }
  }
  return out;
}

/** The unit squares: their four edges, their top-left cell and the one below it. */
function unitSquares(lat: Lattice, rows: number, cols: number) {
  const edgeAt = edgeFinder(lat, rows, cols);
  const out: { top: number; bottom: number; left: number; right: number; corner: number; below: number }[] = [];
  for (let r = 0; r + 1 < rows; r++) {
    for (let c = 0; c + 1 < cols; c++) {
      out.push({
        top: edgeAt(r, c, 0),
        bottom: edgeAt(r + 1, c, 0),
        left: edgeAt(r, c, 1),
        right: edgeAt(r, c + 1, 1),
        corner: r * cols + c,
        below: (r + 1) * cols + c,
      });
    }
  }
  return out;
}

/** Do the ON edges link every pair and cover the board? (Cell degrees are taken as right.) */
function linksPairs(lat: Lattice, state: Int8Array, ends: [number, number][]): boolean {
  let covered = 0;
  for (const [s, t] of ends) {
    let x = s;
    for (let from = -1; ; covered++) {
      const e = lat.edgesOfNode[x].find((f) => state[f] === ON && f !== from);
      if (e === undefined) break;
      const [a, b] = lat.endpoints[e];
      x = a === x ? b : a;
      from = e;
    }
    if (x !== t) return false;
    covered++;
  }
  return covered === lat.nodeCount;
}

/** The cell sets of closed loops among the ON edges (components with no endpoint). */
function closedLoops(lat: Lattice, state: Int8Array, endpoint: Int8Array): number[][] {
  const seen = new Uint8Array(lat.nodeCount);
  const loops: number[][] = [];
  for (let x = 0; x < lat.nodeCount; x++) {
    if (seen[x]) continue;
    const comp: number[] = [];
    let hasEnd = false;
    const stack = [x];
    seen[x] = 1;
    while (stack.length > 0) {
      const y = stack.pop()!;
      comp.push(y);
      if (endpoint[y]) hasEnd = true;
      for (const e of lat.edgesOfNode[y]) {
        if (state[e] !== ON) continue;
        const [a, b] = lat.endpoints[e];
        const z = a === y ? b : a;
        if (!seen[z]) {
          seen[z] = 1;
          stack.push(z);
        }
      }
    }
    if (!hasEnd) loops.push(comp);
  }
  return loops;
}
