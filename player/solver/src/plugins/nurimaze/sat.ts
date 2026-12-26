import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { SatOptions, SatSolver, lit } from "../../sat/solver";
import { NurimazeCanon, NurimazeModel } from "./model";

/**
 * Nurimaze's gate: one round of the native model's propagation, then a SAT encoding, for
 * the big boards where trying every room both ways takes longer than the gate has.
 *
 *  - One variable per undecided room (true = white); no 2x2 of one colour.
 *  - The white cells are a tree rooted at S: each white cell but S has exactly one parent
 *    among its white neighbours, and two white neighbours are always parent and child.
 *  - The route: S, G and the circles are on it, triangles are not; a cell on it has its
 *    parent on it, and (but G) exactly one child.
 *
 * With one parent each, a white region without S holds exactly one loop, so loops are all
 * that is left to rule out. They are cut lazily: a model whose white cells close a loop
 * gets the clause "one of the loop's rooms is black". The colours fix everything else, so
 * uniqueness is: find a loop-free model, block its colours, solve again.
 */
export function classifyNurimaze(
  canon: NurimazeCanon,
  budget?: SearchBudget,
  satOptions?: SatOptions
): { verdict: Verdict; solution: number[][] | null } {
  const deadline = budget?.deadline;
  const root = NurimazeModel.fromCanon(canon, { probe: false });
  if (root.isDead()) return { verdict: "none", solution: null };
  if (root.isSolved()) return { verdict: "unique", solution: root.solution() };

  const { layout } = root;
  const { roomOf, roomCells, nbr, start, goal } = layout;
  const cellCount = layout.rows * layout.cols;
  const solver = new SatSolver(satOptions);
  let ok = true;
  /** Add a clause of literals and constants: true drops it, false drops the literal. */
  const clause = (...parts: (number | boolean)[]) => {
    if (!ok || parts.includes(true)) return;
    ok = solver.addClause(parts.filter((q): q is number => typeof q === "number"));
  };
  const not = (q: number | boolean): number | boolean => (typeof q === "boolean" ? !q : q ^ 1);
  const atMostOne = (qs: (number | boolean)[]) => {
    for (let i = 0; i < qs.length; i++) for (let j = 0; j < i; j++) clause(not(qs[i]), not(qs[j]));
  };

  const roomWhite = roomCells.map((_, room): number | boolean =>
    root.roomState(room) < 0 ? lit(solver.newVars(1)) : root.roomState(room) === 1
  );
  const white = (x: number) => roomWhite[roomOf[x]];
  for (const { rooms } of layout.windows) {
    clause(...rooms.map((room) => roomWhite[room]));
    clause(...rooms.map((room) => not(roomWhite[room])));
  }

  /** parent[x * 4 + d]: the parent of x is its neighbour in direction d. */
  const parent: (number | boolean)[] = new Array(cellCount * 4).fill(false);
  const route: (number | boolean)[] = new Array(cellCount).fill(false);
  const triangles = new Set(layout.triangles);
  const onRoute = new Set([start, goal, ...layout.circles]);
  for (let x = 0; x < cellCount; x++) {
    if (white(x) === false) continue;
    route[x] = onRoute.has(x) || (!triangles.has(x) && lit(solver.newVars(1)));
    for (let d = 0; d < 4; d++) {
      const y = nbr[x * 4 + d];
      if (x !== start && y >= 0 && white(y) !== false) parent[x * 4 + d] = lit(solver.newVars(1));
    }
  }
  for (let x = 0; x < cellCount && ok; x++) {
    if (white(x) === false) continue;
    const parents = [0, 1, 2, 3].map((d) => parent[x * 4 + d]);
    if (x !== start) clause(not(white(x)), ...parents);
    atMostOne(parents);
    clause(not(route[x]), white(x));
    const nextOnRoute: (number | boolean)[] = [];
    for (let d = 0; d < 4; d++) {
      const y = nbr[x * 4 + d];
      if (y < 0 || white(y) === false) continue;
      const up = parent[x * 4 + d];
      const down = parent[y * 4 + (d ^ 1)]; // x is the parent of y
      clause(not(up), white(x));
      clause(not(up), white(y));
      clause(not(up), not(route[x]), route[y]);
      if (d & 1) {
        // Each pair of neighbours once (down and right): linked one way when both white.
        clause(not(white(x)), not(white(y)), up, down);
        clause(not(up), not(down));
      }
      // y follows x on the route: y is on it, with x as its parent.
      if (down !== false && route[y] !== false) {
        const q = lit(solver.newVars(1));
        clause(q ^ 1, down);
        clause(q ^ 1, route[y]);
        clause(q, not(down), not(route[y]));
        nextOnRoute.push(q);
      }
    }
    if (x === goal) for (const q of nextOnRoute) clause(not(q));
    else clause(not(route[x]), ...nextOnRoute);
    atMostOne(nextOnRoute);
  }

  const isWhite = (x: number) => {
    const q = white(x);
    return typeof q === "boolean" ? q : solver.value(q >> 1);
  };
  /** Solve until a loop-free model (true) or none (false), cutting loops on the way. */
  const solveLoopFree = (): boolean => {
    while (ok) {
      if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(solver.conflicts);
      if (!solver.solve(deadline)) return false;
      const loops = whiteLoops(cellCount, nbr, isWhite);
      if (loops.length === 0) return true;
      for (const loop of loops) clause(...[...new Set(loop.map((x) => roomOf[x]))].map((room) => not(roomWhite[room])));
    }
    return false;
  };

  try {
    if (!solveLoopFree()) return { verdict: "none", solution: null };
    const solution = Array.from({ length: layout.rows }, (_, r) =>
      Array.from({ length: layout.cols }, (_, c) => (isWhite(r * layout.cols + c) ? 2 : 1))
    );
    clause(...roomWhite.filter((q) => typeof q === "number").map((q) => (solver.value((q as number) >> 1) ? not(q) : q)));
    if (solveLoopFree()) return { verdict: "multiple", solution: null };
    return { verdict: "unique", solution };
  } catch (err) {
    if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
    throw err;
  }
}

/** The loops among the white cells: per region, the one each non-tree edge of a BFS closes. */
function whiteLoops(cellCount: number, nbr: Int32Array, isWhite: (x: number) => boolean): number[][] {
  const from = new Int32Array(cellCount).fill(-2);
  const depth = new Int32Array(cellCount);
  const loops: number[][] = [];
  for (let s = 0; s < cellCount; s++) {
    if (from[s] !== -2 || !isWhite(s)) continue;
    from[s] = -1;
    const queue = [s];
    for (let i = 0; i < queue.length; i++) {
      const x = queue[i];
      for (let d = 0; d < 4; d++) {
        const y = nbr[x * 4 + d];
        if (y < 0 || y === from[x] || !isWhite(y)) continue;
        if (from[y] === -2) {
          from[y] = x;
          depth[y] = depth[x] + 1;
          queue.push(y);
        } else if (y > x) {
          // Walk both ends up to where they meet.
          const loop = [x, y];
          let [a, b] = [x, y];
          while (a !== b) {
            if (depth[a] >= depth[b]) loop.push((a = from[a]));
            else loop.push((b = from[b]));
          }
          loops.push(loop);
        }
      }
    }
  }
  return loops;
}
