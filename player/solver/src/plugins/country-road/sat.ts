import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { moreThan } from "../../sat/counter";
import { SatOptions, SatSolver, lit } from "../../sat/solver";
import { LoopSolution, loopsOf, noneOrTwo, toEdges } from "../loop/segments";
import { CountryRoadCanon, isAnswer, readBoard } from "./model";

/**
 * Country Road's gate, a SAT encoding: a variable per segment, two of them or none at every
 * cell, and exactly two across the walls of each room; a variable per cell says whether the
 * loop visits it.
 *
 * Being one loop is left out. As every room is crossed twice, of several loops at most one
 * visits all the rooms. Each other gets the clauses "a segment leads out of the rooms it
 * visits" and "if the loop visits this cell, it leaves this loop's cells", and the board is
 * solved again. Two different loops never contain one another, so after the first answer it
 * is enough to ask for one that misses some segment of it.
 */
export function classifyCountryRoad(
  canon: CountryRoadCanon,
  budget?: SearchBudget,
  satOptions?: SatOptions,
): { verdict: Verdict; solution: LoopSolution | null } {
  const board = readBoard(canon);
  const { segments, rays, rooms, roomOf, counts, walled } = board;
  const deadline = budget?.deadline;
  const solver = new SatSolver(satOptions);
  let ok = true;
  const clause = (...lits: number[]) => {
    ok = ok && solver.addClause(lits);
  };
  const fresh = () => lit(solver.newVars(1));

  const line = segments.map(fresh);
  clause(...line);
  /** The segments with one end in the set. */
  const leaving = (inside: (x: number) => boolean) =>
    segments.flatMap(([a, b], s) => (inside(a) !== inside(b) ? [line[s]] : []));
  /** Exactly n of these. */
  const exactly = (n: number, lits: number[]) => {
    const over = moreThan(lits, fresh, clause, n + 1);
    if (n > lits.length) clause();
    else if (n > 0) clause(over[n - 1]);
    if (n < lits.length) clause(over[n] ^ 1);
  };

  const used = rays.map((byDir) => {
    const touching = byDir.flatMap((ray) => (ray.length > 0 ? [line[ray[0]]] : []));
    noneOrTwo(clause, touching);
    const visited = fresh();
    clause(visited ^ 1, ...touching);
    for (const q of touching) clause(visited, q ^ 1);
    return visited;
  });

  if (rooms.length > 1) rooms.forEach((_, id) => exactly(2, leaving((x) => roomOf[x] === id)));
  for (const { room, n } of counts) exactly(n, rooms[room].map((x) => used[x]));
  for (const [a, b] of walled) clause(used[a], used[b]);

  /** Another answer's segments, or null: solve until there is one loop. */
  const next = (): Set<number> | null => {
    for (;;) {
      if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(solver.conflicts);
      if (!ok || !solver.solve(deadline)) return null;
      const loops = loopsOf(board, (s) => solver.value(line[s] >> 1));
      if (loops.length === 1) {
        const answer = new Set(loops[0].segments);
        if (!isAnswer(board, (s) => answer.has(s))) throw new Error("country-road: the SAT model is not an answer");
        clause(...loops[0].segments.map((s) => line[s] ^ 1));
        return answer;
      }
      loops.forEach(({ cells }, i) => {
        const inside = new Set(cells);
        const out = leaving((x) => inside.has(x));
        if (rooms.length === 1) {
          // Either loop may be the answer, but not a loop that visits both and stays in one.
          const other = loops[(i + 1) % loops.length].cells[0];
          for (const x of cells) clause(used[x] ^ 1, used[other] ^ 1, ...out);
          return;
        }
        const visited = new Set(cells.map((x) => roomOf[x]));
        if (visited.size === rooms.length) return;
        clause(...leaving((x) => visited.has(roomOf[x])));
        for (const x of cells) clause(used[x] ^ 1, ...out);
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
