import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { SatOptions, SatSolver, lit } from "../../sat/solver";
import { BalanceLinkCanon, BalanceLinkSolution, isBalanced, readBoard, toEdges } from "./model";

/**
 * Balance Link's gate, a SAT encoding. The two ends fix a line's mirror, so for each pair of
 * identical symbols that has one, `owner[p][x]` says cell x is on pair p's line. A cell and
 * its mirror image share that variable, which halves them. Then:
 *
 *  - a symbol has one segment and exactly one pair; another cell has no segment and no
 *    pair, or two segments and one pair;
 *  - a segment joins cells of the same pair, and that pair also has its mirror image.
 *
 * So the line from a symbol keeps to one pair until it ends, on that pair's other symbol,
 * and equals its own reflection. Nothing rules out stray loops, and nothing needs to: they
 * share no cell with the lines, so dropping them leaves an answer. Two different answers
 * never contain one another, so after the first it is enough to ask for one that misses
 * some segment of it.
 */
export function classifyBalanceLink(
  canon: BalanceLinkCanon,
  budget?: SearchBudget,
  satOptions?: SatOptions,
): { verdict: Verdict; solution: BalanceLinkSolution | null } {
  const board = readBoard(canon);
  const { near, symbols, pairs } = board;
  if (symbols.length === 0) return { verdict: "none", solution: null };
  const deadline = budget?.deadline;
  const solver = new SatSolver(satOptions);
  const fresh = () => lit(solver.newVars(1));
  let ok = true;
  const clause = (...lits: number[]) => {
    ok = ok && solver.addClause(lits);
  };

  const symbolSet = new Set(symbols);
  const cellCount = near.length;
  const segments = new Map<number, number>();
  near.forEach((ys, x) => ys.forEach((y) => x < y && segments.set(x * cellCount + y, fresh())));
  const segment = (x: number, y: number) => segments.get(Math.min(x, y) * cellCount + Math.max(x, y))!;

  const owner = pairs.map(({ mirror }) => {
    const own = new Map<number, number>();
    for (const [x, image] of mirror) own.set(x, own.get(image) ?? fresh());
    return own;
  });

  for (let x = 0; x < cellCount; x++) {
    const touching = near[x].map((y) => segment(x, y));
    const owners = owner.flatMap((own) => own.get(x) ?? []);
    owners.forEach((q, i) => owners.slice(0, i).forEach((r) => clause(q ^ 1, r ^ 1)));
    if (symbolSet.has(x)) {
      clause(...owners);
      clause(...touching);
      touching.forEach((e, i) => touching.slice(0, i).forEach((f) => clause(e ^ 1, f ^ 1)));
      continue;
    }
    for (const e of touching) {
      clause(e ^ 1, ...owners);
      clause(e ^ 1, ...touching.filter((f) => f !== e));
    }
    for (const q of owners) clause(q ^ 1, ...touching);
    touching.forEach((e, i) =>
      touching.slice(0, i).forEach((f, j) => touching.slice(0, j).forEach((g) => clause(e ^ 1, f ^ 1, g ^ 1))),
    );
  }
  pairs.forEach(({ mirror }, p) => {
    for (const [x, q] of owner[p]) {
      for (const y of near[x]) {
        const other = owner[p].get(y);
        if (other === undefined) clause(q ^ 1, segment(x, y) ^ 1);
        else {
          clause(q ^ 1, segment(x, y) ^ 1, other);
          clause(q ^ 1, segment(x, y) ^ 1, segment(mirror.get(x)!, mirror.get(y)!));
        }
      }
    }
  });

  /** The lines of an answer, or null when there is none left. */
  const next = (): number[][] | null => {
    if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(solver.conflicts);
    if (!ok || !solver.solve(deadline)) return null;
    const on = (q: number) => solver.value(q >> 1);
    const lines = pairs.flatMap((pair, p) => {
      const [a, b] = pair.ends;
      if (!on(owner[p].get(a)!)) return [];
      const line = [a];
      for (let x: number | undefined = a; x !== undefined && x !== b; ) {
        const prev: number | undefined = line[line.length - 2];
        x = near[x].find((y) => y !== prev && on(segment(line[line.length - 1], y)));
        if (x !== undefined) line.push(x);
      }
      if (line[line.length - 1] !== b || !isBalanced(line, pair)) throw new Error("balance-link: the SAT model is not an answer");
      return [line];
    });
    clause(...lines.flatMap((line) => line.slice(1).map((x, i) => segment(line[i], x) ^ 1)));
    return lines;
  };

  try {
    const answer = next();
    if (!answer) return { verdict: "none", solution: null };
    if (next()) return { verdict: "multiple", solution: null };
    return { verdict: "unique", solution: toEdges(board, answer) };
  } catch (err) {
    if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
    throw err;
  }
}
