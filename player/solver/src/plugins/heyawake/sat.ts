import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { SatOptions, SatSolver, lit } from "../../sat/solver";
import { HeyawakeCanon, HeyawakeModel } from "./model";

/** A numbered room gets one variable per shading up to this many, else a counter. */
const MAX_PATTERN_VARS = 200;

/**
 * Heyawake's gate: one round of the native model's propagation, then a SAT encoding, for
 * the giant boards where probing every cell at every guess takes longer than the gate has.
 *
 *  - One variable per undecided cell (true = shaded); shaded cells never touch.
 *  - Each window (see `Spec.windows`) has a shaded cell.
 *  - A numbered room takes one of its listed shadings, or counts when it has too many.
 *  - White connectivity is cut lazily: when a model's white cells fall apart, each closed
 *    chain of shaded cells between two parts gets the clause "one of the chain is white".
 *    That clause always holds: a cell in the chain has a neighbour on both sides, and both
 *    are white because shaded cells never touch.
 *
 * Uniqueness: find a connected model, block it, solve again.
 */
export function classifyHeyawake(
  canon: HeyawakeCanon,
  budget?: SearchBudget,
  satOptions?: SatOptions
): { verdict: Verdict; solution: number[][] | null } {
  const deadline = budget?.deadline;
  const root = HeyawakeModel.fromCanon(canon, { probe: false });
  if (root.isDead()) return { verdict: "none", solution: null };
  if (root.isSolved()) return { verdict: "unique", solution: root.solution() };

  const { rows, cols, cellCount, rooms, windows, neighbours } = root.layout;
  const solver = new SatSolver(satOptions);
  let ok = true;
  /** Add a clause of literals and constants: true drops it, false drops the literal. */
  const clause = (...parts: (number | boolean)[]) => {
    if (!ok || parts.includes(true)) return;
    ok = solver.addClause(parts.filter((q): q is number => typeof q === "number"));
  };
  const not = (q: number | boolean): number | boolean => (typeof q === "boolean" ? !q : q ^ 1);

  const shaded = Array.from({ length: cellCount }, (_, x): number | boolean =>
    root.cellState(x) < 0 ? lit(solver.newVars(1)) : root.cellState(x) === 1
  );
  for (let x = 0; x < cellCount; x++) for (const y of neighbours[x]) if (y > x) clause(not(shaded[x]), not(shaded[y]));
  for (const w of windows) clause(...w.map((x) => shaded[x]));

  for (const room of rooms) {
    if (room.clue == null) continue;
    const open = room.cells.filter((x) => typeof shaded[x] === "number");
    if (open.length === 0) continue;
    const patterns = root.livePatterns(room);
    if (patterns && patterns.length <= MAX_PATTERN_VARS) {
      const first = solver.newVars(patterns.length);
      clause(...patterns.map((_, i) => lit(first + i)));
      // Two different patterns differ on some cell, so at most one holds.
      room.cells.forEach((x, i) => {
        if (typeof shaded[x] !== "number") return;
        const on: number[] = [];
        const off: number[] = [];
        patterns.forEach((p, j) => (p & (1 << i) ? on : off).push(lit(first + j)));
        for (const q of on) clause(q ^ 1, shaded[x]);
        for (const q of off) clause(q ^ 1, not(shaded[x]));
        clause(not(shaded[x]), ...on);
        clause(shaded[x], ...off);
      });
    } else {
      const left = room.clue - room.cells.filter((x) => shaded[x] === true).length;
      exactly(solver, clause, open.map((x) => shaded[x] as number), left);
    }
  }

  const isShaded = (x: number) => {
    const q = shaded[x];
    return typeof q === "boolean" ? q : solver.value(q >> 1);
  };
  /** Solve until the white cells connect (true) or nothing is left (false). */
  const solveConnected = (): boolean => {
    while (ok) {
      if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(solver.conflicts);
      if (!solver.solve(deadline)) return false;
      const chains = closedChains(neighbours, isShaded);
      if (chains.length === 0) return true;
      for (const chain of chains) clause(...chain.map((x) => not(shaded[x])));
    }
    return false;
  };

  try {
    if (!solveConnected()) return { verdict: "none", solution: null };
    const solution = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (isShaded(r * cols + c) ? 1 : 0)));
    clause(...shaded.map((q) => (typeof q === "boolean" ? false : solver.value(q >> 1) ? not(q) : q)));
    if (solveConnected()) return { verdict: "multiple", solution: null };
    return { verdict: "unique", solution };
  } catch (err) {
    if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
    throw err;
  }
}

/** Exactly `k` of `lits`, by a counter: s[i][j] = at least j + 1 of the first i + 1. */
function exactly(solver: SatSolver, clause: (...parts: (number | boolean)[]) => void, lits: number[], k: number): void {
  if (k < 0 || k > lits.length) return clause();
  let before: (number | boolean)[] = new Array(k + 1).fill(false);
  for (const q of lits) {
    const now = before.map(() => lit(solver.newVars(1)));
    for (let j = 0; j <= k; j++) {
      const below = j === 0 ? true : before[j - 1];
      const notBelow = typeof below === "boolean" ? !below : below ^ 1;
      const was = before[j];
      const notWas = typeof was === "boolean" ? !was : was ^ 1;
      clause(notWas, now[j]);
      clause(q ^ 1, notBelow, now[j]);
      clause(now[j] ^ 1, was, q);
      clause(now[j] ^ 1, was, below);
    }
    before = now;
  }
  if (k > 0) clause(before[k - 1]);
  clause((before[k] as number) ^ 1);
}

/**
 * The shaded chains that cut the white cells apart (none when they connect): for each
 * white part but the largest, the shaded cells that part it from each region beyond them.
 */
function closedChains(neighbours: number[][], isShaded: (x: number) => boolean): number[][] {
  const n = neighbours.length;
  const part = new Int32Array(n).fill(-1);
  const parts: number[][] = [];
  for (let s = 0; s < n; s++) {
    if (part[s] >= 0 || isShaded(s)) continue;
    const q = [s];
    part[s] = parts.length;
    for (let i = 0; i < q.length; i++) {
      for (const y of neighbours[q[i]]) {
        if (part[y] >= 0 || isShaded(y)) continue;
        part[y] = parts.length;
        q.push(y);
      }
    }
    parts.push(q);
  }
  if (parts.length <= 1) return [];
  const largest = parts.reduce((a, b) => (b.length > a.length ? b : a));
  const chains: number[][] = [];
  const seen = new Set<string>();
  for (const p of parts) {
    if (p === largest) continue;
    // 1: the part and its shaded border; the regions left are flooded one by one.
    const mark = new Uint8Array(n);
    const border: number[] = [];
    for (const x of p) mark[x] = 1;
    for (const x of p) {
      for (const y of neighbours[x]) {
        if (mark[y]) continue;
        mark[y] = 1;
        border.push(y);
      }
    }
    for (const b of border) {
      for (const s of neighbours[b]) {
        if (mark[s]) continue;
        const region = [s];
        mark[s] = 2;
        for (let i = 0; i < region.length; i++) {
          for (const y of neighbours[region[i]]) {
            if (mark[y]) continue;
            mark[y] = 2;
            region.push(y);
          }
        }
        const chain = border.filter((x) => neighbours[x].some((y) => mark[y] === 2));
        for (const x of region) mark[x] = 3;
        const key = chain.sort((a, c) => a - c).join();
        if (!seen.has(key)) chains.push(chain);
        seen.add(key);
      }
    }
  }
  return chains;
}
