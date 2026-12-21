import { SearchBudgetExceeded, Verdict } from "../../drivers";
import { SatSolver, lit } from "../../sat/solver";
import { DoubleChocoModel } from "./model";

/** The cover gives up ("unknown") past this many candidate rooms (memory). */
export const MAX_COVER_ROOMS = 500_000;

/**
 * Double Choco as an exact cover, for boards the room-by-room search can't finish (the
 * 50x64 in Nikoli 192 needs 10^8+ nodes: it re-enters the same dead ends under every
 * guess elsewhere). List every room the board can still hold, then ask SAT for a set
 * that covers each free cell exactly once, with clause learning in place of re-search.
 *
 * Exact because the list is complete (see `allRooms`): any answer is a cover by listed
 * rooms. Uniqueness: block the first cover's rooms (another cover must drop one of them)
 * and solve again. Rooms are counted, not their order, so the verdict matches the
 * search's.
 *
 * `m` is a propagated board; returns the room id per cell of the first answer.
 */
export function coverDoubleChoco(m: DoubleChocoModel, deadline: number | undefined): { verdict: Verdict; owner: Int32Array | null } {
  if (m.isDead()) return { verdict: "none", owner: null };
  if (m.isSolved()) return { verdict: "unique", owner: m.owners() };
  const rooms = m.allRooms(MAX_COVER_ROOMS);
  if (!rooms) return { verdict: "unknown", owner: null };

  const owner = m.owners();
  const solver = new SatSolver();
  const first = solver.newVars(rooms.length);
  const byCell = new Map<number, number[]>();
  rooms.forEach((room, i) => {
    for (const x of room) {
      let list = byCell.get(x);
      if (!list) byCell.set(x, (list = []));
      list.push(lit(first + i));
    }
  });
  let ok = true;
  for (let x = 0; x < owner.length && ok; x++) {
    if (owner[x] !== -1) continue;
    const lits = byCell.get(x) ?? [];
    ok = solver.addClause(lits) && atMostOne(solver, lits);
  }

  const covers: number[][] = [];
  while (ok && covers.length < 2) {
    if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(0);
    if (!solver.solve(deadline)) break;
    const chosen: number[] = [];
    for (let i = 0; i < rooms.length; i++) if (solver.value(first + i)) chosen.push(i);
    covers.push(chosen);
    ok = solver.addClause(chosen.map((i) => lit(first + i, true)));
  }
  if (covers.length !== 1) return { verdict: covers.length === 0 ? "none" : "multiple", owner: null };

  const out = Int32Array.from(owner);
  let id = out.reduce((a, b) => Math.max(a, b), -1) + 1;
  for (const i of covers[0]) {
    for (const x of rooms[i]) out[x] = id;
    id++;
  }
  return { verdict: "unique", owner: out };
}

/** At most one of `lits`: pairwise when few, else a sequential counter. */
function atMostOne(solver: SatSolver, lits: number[]): boolean {
  const n = lits.length;
  if (n <= 5) {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (!solver.addClause([lits[i] ^ 1, lits[j] ^ 1])) return false;
    return true;
  }
  // s[i]: one of lits[0..i] is true.
  const s = solver.newVars(n - 1);
  let ok = solver.addClause([lits[0] ^ 1, lit(s)]);
  for (let i = 1; i < n - 1 && ok; i++) {
    ok =
      solver.addClause([lits[i] ^ 1, lit(s + i)]) &&
      solver.addClause([lit(s + i - 1, true), lit(s + i)]) &&
      solver.addClause([lits[i] ^ 1, lit(s + i - 1, true)]);
  }
  return ok && solver.addClause([lits[n - 1] ^ 1, lit(s + n - 2, true)]);
}
