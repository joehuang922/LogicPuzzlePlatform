import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { SatOptions, SatSolver, lit } from "../../sat/solver";
import { SinkaminoCanon, SinkaminoSolution, isAnswer, readBoard, toStates } from "./model";

/**
 * Sinkamino's gate, a SAT encoding: an island may be any size, so listing shapes is no use.
 *
 * Every island sits on exactly one trail cell, so it is named after it: `member[a][x]` says
 * cell x is in the island on trail cell a. Those cells are ones a can reach without
 * touching black or another trail cell. Then:
 *
 *  - a square is in exactly one island, and neighbouring squares in the same one;
 *  - along a trail, `link[i][j]` says the island at position j follows the one at i, and
 *    `before[j]` copies that island's cells;
 *  - the later island is the earlier one moved by some offset plus one new cell. One offset
 *    variable each: with it on, every cell of `before` lands on a cell of the island that
 *    isn't the new one, and every other cell comes from `before`.
 *
 * Whether an island hangs together is only half stated (every cell has a neighbour in it).
 * A model with a loose piece gets the clause "if this cell is in the island, so is one of
 * the cells around the piece", and is solved again. The squares alone are the answer, so
 * uniqueness is: find one, block its squares, solve again.
 */
export function classifySinkamino(
  canon: SinkaminoCanon,
  budget?: SearchBudget,
  satOptions?: SatOptions,
): { verdict: Verdict; solution: SinkaminoSolution | null } {
  const board = readBoard(canon);
  if (!board) return { verdict: "none", solution: null };
  const { cols, kind, near, trails, passes } = board;
  const deadline = budget?.deadline;
  const cellCount = kind.length;
  const solver = new SatSolver(satOptions);
  let ok = true;
  const fresh = () => lit(solver.newVars(1));
  /** Add a clause of literals and constants: true drops it, false drops the literal. */
  const clause = (...parts: (number | boolean)[]) => {
    if (!ok || parts.includes(true)) return;
    ok = solver.addClause(parts.filter((q): q is number => typeof q === "number"));
  };
  const not = (q: number | boolean): number | boolean => (typeof q === "boolean" ? !q : q ^ 1);
  const checkTime = () => {
    if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(solver.conflicts);
  };

  const square = kind.map((k, x): number | boolean => {
    if (k === 1) return false;
    if (passes[x] > 1) return k === 2 ? (ok = false) : false;
    return k === 2 ? true : fresh();
  });
  if (!ok) return { verdict: "none", solution: null };

  /** Trail cell -> the cells its island could have, with their variables. */
  const member = new Map<number, Map<number, number | boolean>>();
  for (const a of trails.flat()) {
    if (square[a] === false || member.has(a)) continue;
    const own = new Map<number, number | boolean>([[a, square[a]]]);
    for (const x of own.keys()) for (const y of near[x]) if (!own.has(y) && passes[y] === 0) own.set(y, fresh());
    member.set(a, own);
  }
  const inIsland = (a: number, x: number): number | boolean => member.get(a)?.get(x) ?? false;

  try {
    // Squares and islands.
    for (let x = 0; x < cellCount; x++) {
      if (passes[x] > 0 || kind[x] === 1) continue;
      const owners = [...member.values()].flatMap((own) => own.get(x) ?? []);
      clause(not(square[x]), ...owners);
      for (let i = 0; i < owners.length; i++) {
        clause(not(owners[i]), square[x]);
        for (let j = 0; j < i; j++) clause(not(owners[i]), not(owners[j]));
      }
    }
    for (const [a, own] of member) {
      checkTime();
      for (const [x, q] of own) {
        for (const y of near[x]) clause(not(q), not(square[y]), inIsland(a, y));
        if (x === a) continue;
        clause(not(q), square[a]);
        clause(not(q), ...near[x].map((y) => inIsland(a, y)));
      }
    }

    // Trails.
    for (const trail of trails) {
      const follows: number[] = [];
      for (let j = 1; j < trail.length; j++) {
        checkTime();
        const b = trail[j];
        const own = member.get(b);
        if (!own) continue;
        const links: [number, number][] = [];
        for (let i = 0; i < j; i++) {
          const a = trail[i];
          if (square[a] === false) continue;
          const between = trail.slice(i + 1, j).map((x) => square[x]);
          const link = fresh();
          links.push([a, link]);
          clause(link ^ 1, square[a]);
          clause(link ^ 1, square[b]);
          for (const q of between) clause(link ^ 1, not(q));
          clause(link, not(square[a]), not(square[b]), ...between);
        }
        if (links.length === 0) continue;
        const any = fresh();
        follows.push(any);
        clause(any ^ 1, ...links.map(([, link]) => link));

        const before = new Map<number, number>();
        const offsets = new Map<string, [number, number]>();
        for (const [a, link] of links) {
          clause(any, link ^ 1);
          for (const x of member.get(a)!.keys()) if (!before.has(x)) before.set(x, fresh());
          for (const y of own.keys()) {
            const by: [number, number] = [Math.floor(y / cols) - Math.floor(a / cols), (y % cols) - (a % cols)];
            offsets.set(by.join(), by);
          }
        }
        for (const [a, link] of links) {
          for (const [x, q] of before) {
            clause(link ^ 1, q ^ 1, inIsland(a, x));
            clause(link ^ 1, q, not(inIsland(a, x)));
          }
        }
        // The cell this island has over the one before.
        const added = new Map([...own.keys()].map((y) => [y, fresh()]));
        const news = [...added.values()];
        clause(any ^ 1, ...news);
        for (let i = 0; i < news.length; i++) for (let k = 0; k < i; k++) clause(news[i] ^ 1, news[k] ^ 1);
        for (const [y, q] of added) clause(q ^ 1, own.get(y)!);

        const moved: number[] = [];
        for (const [dr, dc] of offsets.values()) {
          const by = fresh();
          moved.push(by);
          const shift = (x: number, sign: number) => {
            const r = Math.floor(x / cols) + sign * dr;
            const c = (x % cols) + sign * dc;
            return r < 0 || c < 0 || c >= cols || r * cols + c >= cellCount ? -1 : r * cols + c;
          };
          for (const [x, q] of before) {
            const y = shift(x, 1);
            clause(by ^ 1, q ^ 1, own.get(y) ?? false);
            if (own.has(y)) clause(by ^ 1, q ^ 1, added.get(y)! ^ 1);
          }
          for (const [y, q] of own) clause(by ^ 1, not(q), added.get(y)!, before.get(shift(y, -1)) ?? false);
        }
        clause(any ^ 1, ...moved);
      }
      clause(...follows); // at least two islands
    }

    /** Another answer's squares, or null: solve until every island hangs together. */
    const next = (): boolean[] | null => {
      for (;;) {
        checkTime();
        if (!ok || !solver.solve(deadline)) return null;
        const on = (q: number | boolean) => (typeof q === "boolean" ? q : solver.value(q >> 1));
        const cuts: (number | boolean)[][] = [];
        for (const [a, own] of member) {
          const loose = new Set([...own].filter(([, q]) => on(q)).map(([x]) => x));
          const flood = (from: number): number[] => {
            loose.delete(from);
            const piece = [from];
            for (const x of piece) for (const y of near[x]) if (loose.delete(y)) piece.push(y);
            return piece;
          };
          if (on(square[a])) flood(a);
          while (loose.size > 0) {
            const piece = flood([...loose][0]);
            const around = new Set(piece.flatMap((x) => near[x]).filter((y) => own.has(y) && !piece.includes(y)));
            const exits = [...around].map((y) => own.get(y)!);
            for (const x of piece) cuts.push([not(own.get(x)!), ...exits]);
          }
        }
        if (cuts.length === 0) {
          const answer = square.map(on);
          if (!isAnswer(board, (x) => answer[x])) throw new Error("sinkamino: the SAT model is not an answer");
          clause(...square.map((q, x) => (answer[x] ? not(q) : q)));
          return answer;
        }
        for (const cut of cuts) clause(...cut);
      }
    };

    const answer = next();
    if (!answer) return { verdict: "none", solution: null };
    if (next()) return { verdict: "multiple", solution: null };
    return { verdict: "unique", solution: toStates(board, (x) => answer[x]) };
  } catch (err) {
    if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
    throw err;
  }
}
