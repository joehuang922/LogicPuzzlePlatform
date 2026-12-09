import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { SatOptions, SatSolver, lit, exactly } from "../../sat/solver";
import { Lattice, OFF, ON, UNDECIDED, edgeGrids } from "../loop/lattice";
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
 * leave it). Uniqueness: find a loop-free model, block its ON edges (with degrees fixed,
 * a different solution must drop one; its direction follows from its edges), and solve
 * again.
 */
export function classifyNumberLink(
  canon: NumberLinkCanon,
  budget?: SearchBudget,
  satOptions?: SatOptions
): { verdict: Verdict; solution: NumberLinkSolution | null } {
  // Root probing gets at most half the budget; the SAT search needs the rest.
  const deadline = budget?.deadline;
  const probeUntil = deadline === undefined ? undefined : Date.now() + Math.max(0, deadline - Date.now()) / 2;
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
  const arcsIn: number[][] = Array.from({ length: lat.nodeCount }, () => []);
  const arcsOut: number[][] = Array.from({ length: lat.nodeCount }, () => []);
  for (let e = 0; e < lat.edgeCount && ok; e++) {
    if (edges[e] === OFF) continue;
    const [a, b] = lat.endpoints[e];
    const ab = lit(solver.newVars(1));
    const ba = lit(solver.newVars(1));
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
  if (!ok) return { verdict: "none", solution: null };

  const state = new Int8Array(lat.edgeCount);
  /** Solve until a loop-free model (true) or none (false), cutting loops on the way. */
  const solveLoopFree = (): boolean => {
    for (;;) {
      if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(solver.conflicts);
      if (!solver.solve(deadline)) return false;
      for (let e = 0; e < lat.edgeCount; e++) state[e] = edgeVar[e] >= 0 ? (solver.value(edgeVar[e]) ? ON : OFF) : edges[e];
      const loops = closedLoops(lat, state, endpoint);
      if (loops.length === 0) return true;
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
        if (!ok) return false;
      }
    }
  };

  try {
    if (!solveLoopFree()) return { verdict: "none", solution: null };
    const solution = { edges: edgeGrids(lat, state) };
    // Another solution drops at least one of these ON edges (root-decided ones can't move).
    const block: number[] = [];
    for (let e = 0; e < lat.edgeCount; e++) if (state[e] === ON && edgeVar[e] >= 0) block.push(lit(edgeVar[e], true));
    clause(block);
    if (!ok) return { verdict: "unique", solution };
    if (solveLoopFree()) return { verdict: "multiple", solution: null };
    return { verdict: "unique", solution };
  } catch (err) {
    if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
    throw err;
  }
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
