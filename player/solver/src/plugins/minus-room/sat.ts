import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { SatOptions, SatSolver, lit } from "../../sat/solver";
import { Board, MinusRoomCanon, fits, readBoard, toGrid } from "./model";

/**
 * Minus Room's gate, a SAT encoding. A room has at most one block per number, so it is cut
 * into at most one shape of k cells for each k: a variable per cell and number, and one per
 * shape a room's block of k can take. A shape says its cells are k and the room's others
 * aren't; a cell that is k needs a shape over it. Circles and 2x2 squares are clauses on the
 * cells. The numbers are the answer, so uniqueness is: find one, block it, solve again.
 */
export function classifyMinusRoom(
  canon: MinusRoomCanon,
  budget?: SearchBudget,
  satOptions?: SatOptions,
): { verdict: Verdict; solution: number[][] | null } {
  const board = readBoard(canon);
  if (!board) return { verdict: "none", solution: null };
  const { max, givens, rooms, circles, squares } = board;
  const deadline = budget?.deadline;
  const solver = new SatSolver(satOptions);
  let ok = true;
  const clause = (...lits: number[]) => {
    ok = ok && solver.addClause(lits);
  };
  const checkTime = () => {
    if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(solver.conflicts);
  };

  const numbers = Array.from({ length: max }, (_, i) => i + 1);
  /** is[x][k]: cell x holds k (index 0 unused). */
  const is = givens.map(() => [-1, ...numbers.map(() => lit(solver.newVars(1)))]);
  is.forEach(([, ...lits], x) => {
    clause(...lits);
    lits.forEach((q, i) => lits.slice(0, i).forEach((r) => clause(q ^ 1, r ^ 1)));
    if (givens[x] > max) clause();
    else if (givens[x] > 0) clause(is[x][givens[x]]);
  });

  try {
    for (const room of rooms) {
      // Too big for one block of each number.
      if (room.length > (max * (max + 1)) / 2) clause();
      for (const k of numbers) {
        if (!ok) break;
        const over = new Map(room.map((x) => [x, [] as number[]]));
        for (const shape of shapesOf(board, room, k, checkTime)) {
          const placed = lit(solver.newVars(1));
          const cells = new Set(shape);
          for (const x of room) clause(placed ^ 1, is[x][k] ^ (cells.has(x) ? 0 : 1));
          for (const x of shape) over.get(x)!.push(placed);
        }
        for (const [x, shapes] of over) clause(is[x][k] ^ 1, ...shapes);
      }
    }
    for (const { a, b, value } of circles) {
      for (const k of numbers) {
        const others = [...new Set([k - value, k + value])].filter((n) => n >= 1 && n <= max);
        clause(is[a][k] ^ 1, ...others.map((n) => is[b][n]));
      }
    }
    for (const square of squares) for (const k of numbers) clause(...square.map((x) => is[x][k] ^ 1));

    /** Another answer, or null. */
    const next = (): number[] | null => {
      checkTime();
      if (!ok || !solver.solve(deadline)) return null;
      const answer = is.map((lits) => numbers.find((k) => solver.value(lits[k] >> 1))!);
      if (!fits(board, answer)) throw new Error("minus-room: the SAT model is not an answer");
      clause(...answer.map((k, x) => is[x][k] ^ 1));
      return answer;
    };

    const answer = next();
    if (!answer) return { verdict: "none", solution: null };
    if (next()) return { verdict: "multiple", solution: null };
    return { verdict: "unique", solution: toGrid(board, answer) };
  } catch (err) {
    if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
    throw err;
  }
}

/**
 * Every joined set of k cells of the room that can be its block of k: no other given in it,
 * and all of the room's given ks.
 */
function* shapesOf({ givens, near }: Board, room: number[], k: number, checkTime: () => void): Generator<number[]> {
  const free = new Set(room.filter((x) => givens[x] === 0 || givens[x] === k));
  const must = room.filter((x) => givens[x] === k);
  let steps = 0;
  /** Grow `shape` by cells of `edge`; those already `met` were in it or passed over. */
  function* grow(shape: number[], edge: number[], met: Set<number>): Generator<number[]> {
    if (++steps % 1024 === 0) checkTime();
    if (shape.length === k) {
      if (must.every((x) => shape.includes(x))) yield shape;
      return;
    }
    for (let i = 0; i < edge.length; i++) {
      const added = near[edge[i]].filter((y) => free.has(y) && !met.has(y));
      yield* grow([...shape, edge[i]], [...edge.slice(i + 1), ...added], new Set([...met, ...added]));
    }
  }
  if (must.length > 0) {
    yield* grow([], [must[0]], new Set([must[0]]));
    return;
  }
  for (const start of room) {
    if (!free.has(start)) continue;
    yield* grow([start], near[start].filter((y) => free.has(y)), new Set([start, ...near[start]]));
    // The shapes with this cell are done.
    free.delete(start);
  }
}
