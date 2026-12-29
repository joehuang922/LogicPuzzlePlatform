import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { moreThan } from "../../sat/counter";
import { SatOptions, SatSolver, lit } from "../../sat/solver";
import { HalfFullPaintCanon, HalfFullPaintSolution, fits, groupsOf, readBoard, toStates } from "./model";

/**
 * Half-Full Paint's gate, a SAT encoding: a variable per cell (shaded or not) and one per
 * even room saying it is half shaded, which counts its cells; otherwise they are all alike.
 *
 * That each colour of a room is joined is left out. A model with a colour in pieces gets,
 * for each piece, "if this cell and one of another piece have the colour, so does a cell
 * around this piece", and is solved again. The cells are the answer, so uniqueness is: find
 * one, block it, solve again.
 */
export function classifyHalfFullPaint(
  canon: HalfFullPaintCanon,
  budget?: SearchBudget,
  satOptions?: SatOptions,
): { verdict: Verdict; solution: HalfFullPaintSolution | null } {
  const board = readBoard(canon);
  if (!board) return { verdict: "none", solution: null };
  const { circles, rooms, near } = board;
  const deadline = budget?.deadline;
  const solver = new SatSolver(satOptions);
  let ok = true;
  const clause = (...lits: number[]) => {
    ok = ok && solver.addClause(lits);
  };
  const fresh = () => lit(solver.newVars(1));
  const checkTime = () => {
    if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(solver.conflicts);
  };

  const cell = near.map(fresh);

  for (const { cells, color } of circles) {
    const half = cells.length / 2;
    const lits = cells.map((x) => cell[x]);
    // Over half: any half of the cells has one. Equal: any set bigger than half has both.
    if (color !== 2) for (const set of subsets(lits, half)) clause(...set.map((q) => (color === 1 ? q : q ^ 1)));
    else {
      for (const set of subsets(lits, half + 1)) {
        clause(...set);
        clause(...set.map((q) => q ^ 1));
      }
    }
  }

  try {
    for (const room of rooms) {
      checkTime();
      const lits = room.map((x) => cell[x]);
      const half = room.length / 2;
      const mixed = room.length % 2 === 0 ? [fresh()] : [];
      for (let i = 1; i < lits.length; i++) {
        clause(...mixed, lits[i], lits[i - 1] ^ 1);
        clause(...mixed, lits[i] ^ 1, lits[i - 1]);
      }
      if (mixed.length === 0) continue;
      const over = moreThan(lits, fresh, clause, half + 1);
      clause(mixed[0] ^ 1, over[half - 1]);
      clause(mixed[0] ^ 1, over[half] ^ 1);
    }

    /** Another answer, or null: solve until every colour of every room is joined. */
    const next = (): boolean[] | null => {
      for (;;) {
        checkTime();
        if (!ok || !solver.solve(deadline)) return null;
        const shaded = cell.map((q) => solver.value(q >> 1));
        let joined = true;
        for (const room of rooms) {
          for (const color of [true, false]) {
            const groups = groupsOf(board, room.filter((x) => shaded[x] === color));
            if (groups.length < 2) continue;
            joined = false;
            const has = (x: number) => cell[x] ^ (color ? 0 : 1);
            groups.forEach((group, i) => {
              const inside = new Set(group);
              const around = new Set(group.flatMap((x) => near[x]).filter((y) => !inside.has(y)));
              const other = groups[(i + 1) % groups.length][0];
              for (const x of group) clause(has(x) ^ 1, has(other) ^ 1, ...[...around].map(has));
            });
          }
        }
        if (!joined) continue;
        if (!fits(board, shaded)) throw new Error("half-full-paint: the SAT model is not an answer");
        clause(...cell.map((q, x) => q ^ (shaded[x] ? 1 : 0)));
        return shaded;
      }
    };

    const answer = next();
    if (!answer) return { verdict: "none", solution: null };
    if (next()) return { verdict: "multiple", solution: null };
    return { verdict: "unique", solution: toStates(board, answer) };
  } catch (err) {
    if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
    throw err;
  }
}

/** Every way to pick `size` of these. */
function subsets(items: number[], size: number): number[][] {
  if (size === 0) return [[]];
  return items.flatMap((q, i) => subsets(items.slice(i + 1), size - 1).map((rest) => [q, ...rest]));
}
