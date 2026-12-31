import { SearchBudget, SearchBudgetExceeded, Verdict } from "../drivers";
import { moreThan } from "./counter";
import { SatOptions, SatSolver, lit } from "./solver";

/** Clauses being built up for the SAT solver, and the last model's values. */
export class Cnf {
  private readonly solver: SatSolver;
  private ok = true;

  constructor(
    private readonly deadline?: number,
    options?: SatOptions,
  ) {
    this.solver = new SatSolver(options);
  }

  /** At least one of these holds. */
  clause = (...lits: number[]): void => {
    this.ok = this.ok && this.solver.addClause(lits);
  };

  fresh = (): number => lit(this.solver.newVars(1));

  /** At least n of these few hold, or one of `unless` does. */
  atLeast(n: number, lits: number[], ...unless: number[]): void {
    if (n > 0) for (const set of subsets(lits, lits.length - n + 1)) this.clause(...set, ...unless);
  }

  /** At most n of these few hold, or one of `unless` does. */
  atMost(n: number, lits: number[], ...unless: number[]): void {
    for (const set of subsets(lits, n + 1)) this.clause(...set.map((q) => q ^ 1), ...unless);
  }

  /** Exactly n of these hold, however many there are, or one of `unless` does. */
  exactly(n: number, lits: number[], ...unless: number[]): void {
    const over = moreThan(lits, this.fresh, this.clause, n + 1);
    if (n > lits.length) this.clause(...unless);
    else if (n > 0) this.clause(over[n - 1], ...unless);
    if (n < lits.length) this.clause(over[n] ^ 1, ...unless);
  }

  exactlyOne(lits: number[]): void {
    if (lits.length > 8) this.exactly(1, lits);
    else {
      this.clause(...lits);
      this.atMost(1, lits);
    }
  }

  /** A literal that holds when any of these does, and only then. */
  any(lits: number[]): number {
    const some = this.fresh();
    this.clause(some ^ 1, ...lits);
    for (const q of lits) this.clause(some, q ^ 1);
    return some;
  }

  /** Call inside long loops: stops the work once the budget is spent. */
  checkTime = (): void => {
    if (this.deadline !== undefined && Date.now() >= this.deadline) throw new SearchBudgetExceeded(this.solver.conflicts);
  };

  solve(): boolean {
    this.checkTime();
    return this.ok && this.solver.solve(this.deadline);
  }

  /** Does the literal hold in the model just found? */
  on = (q: number): boolean => this.solver.value(q >> 1) !== ((q & 1) === 1);
}

/** Every way to pick `size` of these. */
function subsets(items: number[], size: number): number[][] {
  if (size <= 0) return [[]];
  return items.flatMap((q, i) => subsets(items.slice(i + 1), size - 1).map((rest) => [q, ...rest]));
}

/** An answer, and literals of its model that no other answer has all of. */
export interface Found<S> {
  solution: S;
  key: number[];
}

/**
 * A gate as a SAT encoding: `encode` states the rules and returns how to read a model. That
 * gives the answer, or null once it has added clauses against a rule the model breaks (one
 * loop, one connected area: rules too big to state up front). Uniqueness is: find an answer,
 * rule it out, solve again.
 */
export function classifySat<S>(
  encode: (cnf: Cnf) => () => Found<S> | null,
  budget?: SearchBudget,
  options?: SatOptions,
): { verdict: Verdict; solution: S | null } {
  const cnf = new Cnf(budget?.deadline, options);
  try {
    const read = encode(cnf);
    const next = (): S | null => {
      while (cnf.solve()) {
        const found = read();
        if (!found) continue;
        cnf.clause(...found.key.map((q) => q ^ 1));
        return found.solution;
      }
      return null;
    };
    const answer = next();
    if (answer === null) return { verdict: "none", solution: null };
    return next() === null ? { verdict: "unique", solution: answer } : { verdict: "multiple", solution: null };
  } catch (err) {
    if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
    throw err;
  }
}

/**
 * `classifySat` for encodings where an unlucky variable order can cost a hundred times the
 * usual: an attempt that takes more than `conflicts` starts over in another order, with
 * twice as many each time. The orders are fixed, so the same board always goes the same way.
 */
export function classifySatInAttempts<S>(
  conflicts: number,
  encode: (cnf: Cnf) => () => Found<S> | null,
  budget?: SearchBudget,
  options?: SatOptions,
): { verdict: Verdict; solution: S | null } {
  for (let attempt = 0; ; attempt++) {
    const seed = (options?.seed ?? 0) + attempt * 1000;
    const result = classifySat(encode, budget, { ...options, seed, maxConflicts: conflicts * 2 ** attempt });
    if (result.verdict !== "unknown" || (budget?.deadline !== undefined && Date.now() >= budget.deadline)) return result;
  }
}

/** Every literal as the last model has it, for a `Found` key that pins them all. */
export const asFound = (cnf: Cnf, lits: number[]): number[] => lits.map((q) => (cnf.on(q) ? q : q ^ 1));

/** The groups that the joined ones of `items` form. */
export function groupsOf(items: number[], near: (x: number) => number[]): number[][] {
  const left = new Set(items);
  const groups: number[][] = [];
  for (const start of items) {
    if (!left.delete(start)) continue;
    const group = [start];
    for (const x of group) for (const y of near(x)) if (left.delete(y)) group.push(y);
    groups.push(group);
  }
  return groups;
}

/**
 * "The cells in the set hang together", checked on a model: true if they do. Otherwise each
 * piece gets "if this cell and one of another piece are in the set, so is one around this
 * piece", and the board is to be solved again. `within[x]` says cell x is in the set.
 */
export function joined(cnf: Cnf, within: number[], near: number[][]): boolean {
  const groups = groupsOf(within.flatMap((q, x) => (cnf.on(q) ? [x] : [])), (x) => near[x]);
  if (groups.length < 2) return true;
  groups.forEach((group, i) => {
    const inside = new Set(group);
    const around = [...new Set(group.flatMap((x) => near[x]))].filter((x) => !inside.has(x)).map((x) => within[x]);
    const other = within[groups[(i + 1) % groups.length][0]];
    for (const x of group) cnf.clause(within[x] ^ 1, other ^ 1, ...around);
  });
  return false;
}

/**
 * The same for a loop: "the lines hang together", where line s joins the nodes `ends[s]` and
 * `used[x]` says a line touches node x. At least one line must be drawn.
 */
export function oneLoop(cnf: Cnf, ends: [number, number][], line: number[], used: number[]): boolean {
  const near: number[][] = used.map(() => []);
  ends.forEach(([a, b], s) => {
    if (!cnf.on(line[s])) return;
    near[a].push(b);
    near[b].push(a);
  });
  const loops = groupsOf(near.flatMap((to, x) => (to.length > 0 ? [x] : [])), (x) => near[x]);
  if (loops.length < 2) return true;
  loops.forEach((loop, i) => {
    const inside = new Set(loop);
    const leaving = line.filter((_, s) => inside.has(ends[s][0]) !== inside.has(ends[s][1]));
    const other = used[loops[(i + 1) % loops.length][0]];
    for (const x of loop) cnf.clause(used[x] ^ 1, other ^ 1, ...leaving);
  });
  return false;
}
