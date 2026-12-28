import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { SatOptions, SatSolver, lit } from "../../sat/solver";
import { OminoTreeCanon, OminoTreeSolution, isAnswer, piecesOf, readBoard, toWalls } from "./model";

/**
 * Omino Tree's gate, a SAT encoding. `same(x, y)` says two cells are in one block, for every
 * pair of cells, with the clauses that make it an equivalence. Then:
 *
 *  - every cell shares its block with an arrow's start or end;
 *  - a number counts the cells of its block;
 *  - across an arrow, the end block is the start block moved by some offset plus one new
 *    cell. One offset variable each: with it on, the start's cells land on cells of the end
 *    other than the new one, and those all come from the start.
 *
 * Whether a block hangs together is only half stated (a cell sharing a block with one that
 * isn't its neighbour has a neighbour in it). A model with a block in pieces gets the clause
 * "if these two cells share a block, so does one of the cells around the first's piece", and
 * is solved again. The borders between blocks are the answer, so uniqueness is: find one,
 * block it, solve again.
 */
export function classifyOminoTree(
  canon: OminoTreeCanon,
  budget?: SearchBudget,
  satOptions?: SatOptions,
): { verdict: Verdict; solution: OminoTreeSolution | null } {
  const board = readBoard(canon);
  if (!board) return { verdict: "none", solution: null };
  const { rows, cols, numbers, near, borders, arrows } = board;
  const cellCount = near.length;
  const deadline = budget?.deadline;
  const solver = new SatSolver(satOptions);
  let ok = true;
  /** Add a clause of literals and constants: true drops it, false drops the literal. */
  const clause = (...parts: (number | boolean)[]) => {
    if (!ok || parts.includes(true)) return;
    ok = solver.addClause(parts.filter((q): q is number => typeof q === "number"));
  };
  const not = (q: number | boolean): number | boolean => (typeof q === "boolean" ? !q : q ^ 1);
  const fresh = () => lit(solver.newVars(1));
  const checkTime = () => {
    if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(solver.conflicts);
  };

  const pair: (number | boolean)[] = new Array(cellCount * cellCount).fill(true);
  const same = (x: number, y: number) => pair[x * cellCount + y];
  const apart = new Set(arrows.flatMap(([a, b]) => [a * cellCount + b, b * cellCount + a]));
  const distance = (x: number, y: number) =>
    Math.abs(Math.floor(x / cols) - Math.floor(y / cols)) + Math.abs((x % cols) - (y % cols));
  for (let x = 0; x < cellCount; x++) {
    for (let y = 0; y < x; y++) {
      const [m, n] = [numbers[x], numbers[y]];
      const never =
        apart.has(x * cellCount + y) || (m > 0 && n > 0 && m !== n) || (Math.max(m, n) > 0 && distance(x, y) >= Math.max(m, n));
      pair[x * cellCount + y] = pair[y * cellCount + x] = never ? false : fresh();
    }
  }

  try {
    for (let x = 0; x < cellCount; x++) {
      checkTime();
      for (let y = 0; y < x; y++) {
        if (same(x, y) === false) {
          for (let z = 0; z < cellCount; z++) if (z !== x && z !== y) clause(not(same(x, z)), not(same(y, z)));
          continue;
        }
        for (let z = 0; z < cellCount; z++) if (z !== x && z !== y) clause(not(same(x, z)), not(same(y, z)), same(x, y));
        if (near[x].includes(y)) continue;
        clause(not(same(x, y)), ...near[x].map((z) => same(z, y)));
        clause(not(same(x, y)), ...near[y].map((z) => same(z, x)));
      }
    }

    const ends = [...new Set(arrows.flat())];
    for (let x = 0; x < cellCount; x++) clause(...ends.map((t) => same(x, t)));

    // Counting: atLeast[k] after some cells says more than k of them are in the block.
    numbers.forEach((n, x) => {
      if (n === 0) return;
      let atLeast: (number | boolean)[] = new Array(n + 1).fill(false);
      for (let y = 0; y < cellCount; y++) {
        const q = same(x, y);
        if (q === false) continue;
        atLeast = atLeast.map((before, k) => {
          const below = k === 0 ? true : atLeast[k - 1];
          if (q === true) return below;
          if (before === true) return true;
          if (below === false) return false;
          const now = fresh();
          clause(now, not(before));
          clause(now, q ^ 1, not(below));
          clause(now ^ 1, before, q);
          clause(now ^ 1, before, below);
          return now;
        });
      }
      clause(atLeast[n - 1]);
      clause(not(atLeast[n]));
    });

    for (const [a, b] of arrows) {
      checkTime();
      const added = near.map((_, y) => {
        const q = fresh();
        clause(q ^ 1, same(b, y));
        return q;
      });
      clause(...added);
      added.forEach((q, y) => added.slice(0, y).forEach((r) => clause(q ^ 1, r ^ 1)));
      const offsets: number[] = [];
      // The offset takes the start cell to some cell of the end block.
      for (let to = 0; to < cellCount; to++) {
        if (same(b, to) === false) continue;
        const by = fresh();
        offsets.push(by);
        const dr = Math.floor(to / cols) - Math.floor(a / cols);
        const dc = (to % cols) - (a % cols);
        const shift = (x: number, sign: number) => {
          const r = Math.floor(x / cols) + sign * dr;
          const c = (x % cols) + sign * dc;
          return r < 0 || c < 0 || r >= rows || c >= cols ? -1 : r * cols + c;
        };
        for (let x = 0; x < cellCount; x++) {
          const y = shift(x, 1);
          clause(by ^ 1, not(same(a, x)), y >= 0 && same(b, y));
          if (y >= 0) clause(by ^ 1, not(same(a, x)), added[y] ^ 1);
          const from = shift(x, -1);
          clause(by ^ 1, not(same(b, x)), added[x], from >= 0 && same(a, from));
        }
      }
      clause(...offsets);
    }

    /** Another answer, as each cell's block, or null: solve until every block hangs together. */
    const next = (): number[][] | null => {
      for (;;) {
        checkTime();
        if (!ok || !solver.solve(deadline)) return null;
        const on = (x: number, y: number) => {
          const q = same(x, y);
          return typeof q === "boolean" ? q : solver.value(q >> 1);
        };
        const piece = piecesOf(board, on);
        const cuts: (number | boolean)[][] = [];
        for (let x = 0; x < cellCount; x++) {
          const around = [...new Set(piece[x].flatMap((z) => near[z]))].filter((z) => piece[z] !== piece[x]);
          for (let y = 0; y < cellCount; y++) {
            if (piece[x] !== piece[y] && on(x, y)) cuts.push([not(same(x, y)), ...around.map((z) => same(x, z))]);
          }
        }
        if (cuts.length === 0) {
          if (!isAnswer(board, piece)) throw new Error("omino-tree: the SAT model is not an answer");
          clause(...borders.map(([x, y]) => (on(x, y) ? not(same(x, y)) : same(x, y))));
          return piece;
        }
        for (const cut of cuts) clause(...cut);
      }
    };

    const answer = next();
    if (!answer) return { verdict: "none", solution: null };
    if (next()) return { verdict: "multiple", solution: null };
    return { verdict: "unique", solution: toWalls(board, answer) };
  } catch (err) {
    if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
    throw err;
  }
}
