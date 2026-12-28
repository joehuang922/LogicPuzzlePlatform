import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { SatOptions, SatSolver, lit } from "../../sat/solver";
import { LoopSolution, loopsOf, noneOrTwo, toEdges } from "../loop/segments";
import { LRingCanon, isAnswer, readBoard } from "./model";

/** A literal, or a constant where the border settles it. */
type Term = number | boolean;
const not = (q: Term): Term => (typeof q === "boolean" ? !q : q ^ 1);

/** "The line runs straight from cell x in direction d for more than k segments". */
export function armLengths(
  rays: number[][][],
  line: number[],
  clause: (...parts: Term[]) => void,
  fresh: () => number,
): (x: number, d: number, k: number) => Term {
  const run = rays.map((byDir) =>
    byDir.map((ray) => {
      const longer: number[] = [];
      for (const s of ray) {
        const before = longer[longer.length - 1];
        if (before === undefined) {
          longer.push(line[s]);
          continue;
        }
        const q = fresh();
        clause(q ^ 1, before);
        clause(q ^ 1, line[s]);
        clause(q, before ^ 1, line[s] ^ 1);
        longer.push(q);
      }
      return longer;
    }),
  );
  return (x, d, k) => run[x][d][k] ?? false;
}

/** The line turns at the arrow in cell x, and its arm that way, `a`, is one longer than the other. */
export function longerArm(
  byDir: number[][],
  x: number,
  a: number,
  longer: (x: number, d: number, k: number) => Term,
  clause: (...parts: Term[]) => void,
): void {
  clause(longer(x, a, 0));
  clause(not(longer(x, (a + 2) % 4, 0)));
  for (const d of [(a + 1) % 4, (a + 3) % 4]) {
    const side = longer(x, d, 0);
    for (let k = 0; k <= Math.max(byDir[a].length, byDir[d].length); k++) {
      clause(not(side), not(longer(x, a, k + 1)), longer(x, d, k));
      clause(not(side), longer(x, a, k + 1), not(longer(x, d, k)));
    }
  }
}

/**
 * The gate of L-Ring and Perfect L-Ring, a SAT encoding with a variable per segment, two of
 * them or none at every cell. `run[x][d][k]` says the line runs straight from x in direction
 * d for more than k segments, so an arm is as long as its number of true runs:
 *
 *  - from an arrow, the arm it points along has more than k + 1 segments exactly when the
 *    other has more than k;
 *  - in Perfect L-Ring, no other turn has an arm of k + 1 and one of k segments.
 *
 * Being one loop is left out. A model whose arrows are on different loops gets the clause
 * "the line leaves this loop's cells", and is solved again. Loops without arrows don't
 * matter: dropping them leaves an answer. Two different answers never contain one another,
 * so after the first it is enough to ask for one that misses some segment of it.
 */
export function classifyLRing(
  canon: LRingCanon,
  perfect = false,
  budget?: SearchBudget,
  satOptions?: SatOptions,
): { verdict: Verdict; solution: LoopSolution | null } {
  const board = readBoard(canon, perfect);
  const { segments, rays, arrow } = board;
  const deadline = budget?.deadline;
  const solver = new SatSolver(satOptions);
  let ok = true;
  /** Add a clause of literals and constants: true drops it, false drops the literal. */
  const clause = (...parts: Term[]) => {
    if (!ok || parts.includes(true)) return;
    ok = solver.addClause(parts.filter((q): q is number => typeof q === "number"));
  };
  const line = segments.map(() => lit(solver.newVars(1)));

  const longer = armLengths(rays, line, clause, () => lit(solver.newVars(1)));

  rays.forEach((byDir, x) => {
    const touching = byDir.filter((ray) => ray.length > 0).map((ray) => line[ray[0]]);
    noneOrTwo(clause, touching);
    if (arrow[x] >= 0) {
      longerArm(byDir, x, arrow[x], longer, clause);
    } else if (perfect) {
      for (const d of [0, 1, 2, 3]) {
        for (const e of [(d + 1) % 4, (d + 3) % 4]) {
          // d's arm has k segments and e's k + 1.
          for (let k = 1; k <= byDir[d].length; k++) {
            clause(not(longer(x, d, k - 1)), longer(x, d, k), not(longer(x, e, k)), longer(x, e, k + 1));
          }
        }
      }
    }
  });
  clause(...line);

  const arrows = arrow.filter((d) => d >= 0).length;
  /** Another answer's segments, or null: solve until one loop has every arrow. */
  const next = (): Set<number> | null => {
    for (;;) {
      if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(solver.conflicts);
      if (!ok || !solver.solve(deadline)) return null;
      const loops = loopsOf(board, (s) => solver.value(line[s] >> 1));
      const has = loops.map(({ cells }) => cells.filter((x) => arrow[x] >= 0).length);
      const whole = has.indexOf(arrows);
      if (whole >= 0) {
        const answer = new Set(loops[whole].segments);
        if (!isAnswer(board, (s) => answer.has(s))) throw new Error("l-ring: the SAT model is not an answer");
        clause(...[...answer].map((s) => line[s] ^ 1));
        return answer;
      }
      loops.forEach(({ cells }, i) => {
        if (has[i] === 0) return;
        const inside = new Set(cells);
        clause(...segments.flatMap(([a, b], s) => (inside.has(a) !== inside.has(b) ? [line[s]] : [])));
      });
    }
  };

  try {
    const answer = next();
    if (!answer) return { verdict: "none", solution: null };
    if (next()) return { verdict: "multiple", solution: null };
    return { verdict: "unique", solution: toEdges(board, (s) => answer.has(s)) };
  } catch (err) {
    if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
    throw err;
  }
}
