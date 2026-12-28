import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { SatOptions, SatSolver, lit } from "../../sat/solver";
import { LoopSolution, loopsOf, noneOrTwo, toEdges } from "../loop/segments";
import { KINDS, Kind, YajilixCanon, isAnswer, readBoard } from "./model";

/**
 * The gate of Yajilix and Majority Yajilix, a SAT encoding: a variable per segment, two of
 * them or none at every cell, and one per cell and kind (turn, straight, off the loop). Each
 * clue counts the kinds along its arrow in unary, which states both a number and "more than
 * either other kind".
 *
 * Being one loop is left out. A model with several gets, for each of them, clauses saying
 * "if the loop visits both this cell and one on another loop, it leaves this loop's cells",
 * and is solved again. Two different loops never contain one another, so after the first
 * answer it is enough to ask for one that misses some segment of it.
 */
export function classifyYajilix(
  canon: YajilixCanon,
  budget?: SearchBudget,
  satOptions?: SatOptions,
): { verdict: Verdict; solution: LoopSolution | null } {
  const board = readBoard(canon);
  const { segments, rays, blocked, clues } = board;
  const deadline = budget?.deadline;
  const solver = new SatSolver(satOptions);
  let ok = true;
  const clause = (...lits: number[]) => {
    ok = ok && solver.addClause(lits);
  };
  const fresh = () => lit(solver.newVars(1));

  const line = segments.map(fresh);
  segments.forEach(([a, b], s) => {
    if (blocked[a] || blocked[b]) clause(line[s] ^ 1);
  });
  clause(...line);

  const is = rays.map((byDir): Record<Kind, number> => {
    const kinds = { L: fresh(), I: fresh(), X: fresh() };
    const { L, I, X } = kinds;
    clause(L, I, X);
    clause(L ^ 1, I ^ 1);
    clause(L ^ 1, X ^ 1);
    clause(I ^ 1, X ^ 1);
    const touching = byDir.map((ray) => (ray.length > 0 ? line[ray[0]] : undefined));
    const present = touching.filter((q) => q !== undefined);
    noneOrTwo(clause, present);
    clause(X, ...present);
    for (const q of present) clause(X ^ 1, q ^ 1);
    touching.forEach((q, d) =>
      touching.slice(0, d).forEach((r, e) => {
        if (q !== undefined && r !== undefined) clause(q ^ 1, r ^ 1, d - e === 2 ? I : L);
      }),
    );
    return kinds;
  });

  /** Literals for "more than k of these are true", k from 0 up. */
  const moreThan = (lits: number[]): number[] =>
    lits.reduce<number[]>((before, q, seen) => {
      const now: number[] = [];
      for (let k = 0; k <= seen; k++) {
        const sum = fresh();
        now.push(sum);
        // sum = before[k] or (q and before[k - 1]), where before[-1] is true.
        const [same, less] = [before[k], before[k - 1]];
        clause(sum, q ^ 1, ...(k > 0 ? [less ^ 1] : []));
        if (same !== undefined) clause(sum, same ^ 1);
        clause(sum ^ 1, q, ...(same !== undefined ? [same] : []));
        if (k > 0) clause(sum ^ 1, less, ...(same !== undefined ? [same] : []));
      }
      return now;
    }, []);

  for (const clue of clues) {
    const count = (kind: Kind) => moreThan(clue.line.map((x) => is[x][kind]));
    const own = count(clue.kind);
    if (clue.num !== undefined) {
      if (clue.num > own.length) clause();
      if (clue.num > 0 && clue.num <= own.length) clause(own[clue.num - 1]);
      if (clue.num < own.length) clause(own[clue.num] ^ 1);
      continue;
    }
    // More than either other kind, so at least one.
    clause(...own.slice(0, 1));
    for (const kind of KINDS) {
      if (kind === clue.kind) continue;
      count(kind).forEach((q, k) => clause(q ^ 1, ...own.slice(k + 1, k + 2)));
    }
  }

  /** Another answer's segments, or null: solve until there is one loop. */
  const next = (): Set<number> | null => {
    for (;;) {
      if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(solver.conflicts);
      if (!ok || !solver.solve(deadline)) return null;
      const loops = loopsOf(board, (s) => solver.value(line[s] >> 1));
      if (loops.length === 1) {
        const answer = new Set(loops[0].segments);
        if (!isAnswer(board, (s) => answer.has(s))) throw new Error("yajilix: the SAT model is not an answer");
        clause(...loops[0].segments.map((s) => line[s] ^ 1));
        return answer;
      }
      loops.forEach(({ cells }, i) => {
        const inside = new Set(cells);
        const out = segments.flatMap(([a, b], s) => (inside.has(a) !== inside.has(b) ? [line[s]] : []));
        const other = loops[(i + 1) % loops.length].cells[0];
        for (const x of cells) clause(is[x].X, is[other].X, ...out);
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
