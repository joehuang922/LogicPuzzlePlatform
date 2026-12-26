import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { SatOptions, SatSolver, lit, exactly } from "../../sat/solver";
import { BODY, HEAD_SIDE, NONE, OPPOSITE, PencilsCanon, PencilsModel, PencilsSolution, TRAIL } from "./model";

/**
 * Pencils' gate: the native model's root deductions, then a SAT encoding, for the big
 * boards whose backtracking search re-explores the same dead ends in every branch.
 *
 * Every pencil is a directed path: body end -> head -> trail end. Each cell takes exactly
 * one of twelve roles (one variable each, only those the clue and the board allow):
 *
 *  - body[d]: on a body whose head lies on side d;
 *  - head[d]: a head pointing to side d (its body behind it);
 *  - trail[d]: a trail cell whose previous cell (nearer the head) is on side d.
 *
 * and carries one count, order-encoded as "count >= k": along a body it counts up from 1
 * at the far end, the head copies it (the pencil's length), and along the trail it counts
 * down to 0 at the last cell. That states "trail as long as the body" and leaves no room
 * for loops. A number also picks one placement of its body.
 *
 * The roles fix the answer and the counts follow from them, so uniqueness is: find a
 * solution, block its roles, solve again.
 */
export function classifyPencils(
  canon: PencilsCanon,
  budget?: SearchBudget,
  satOptions?: SatOptions,
): { verdict: Verdict; solution: PencilsSolution | null } {
  const deadline = budget?.deadline;
  // Propagation only: probing the root took ~1s on a 45x31 and didn't shorten the search.
  const root = PencilsModel.fromCanon(canon, { probe: false });
  if (root.isDead()) return { verdict: "none", solution: null };
  if (root.isSolved()) return { verdict: "unique", solution: root.solution() };

  const { spec, dom } = root;
  const { cols, cellCount, edgeOf, ends, edgeCount, canon: clue } = spec;
  const step = [-cols, cols, -1, 1];
  const next = (x: number, d: number) => (edgeOf[x * 4 + d] >= 0 ? x + step[d] : -1);
  const solver = new SatSolver(satOptions);
  let ok = true;
  /** Add a clause of literals and constants: true drops it, false drops the literal. */
  const clause = (...parts: (number | boolean)[]) => {
    if (!ok || parts.includes(true)) return;
    ok = solver.addClause(parts.filter((q): q is number => typeof q === "number"));
  };
  const not = (q: number | boolean): number | boolean => (typeof q === "boolean" ? !q : q ^ 1);

  // The longest pencil there can be: the longest straight run of cells one body could fill.
  let longest = 1;
  for (let x = 0; x < cellCount; x++) {
    for (const d of [1, 3]) {
      let number = 0;
      let run = 0;
      for (let y = x; y >= 0 && clue[y] >= 0; y = next(y, d)) {
        if (clue[y] > 0 && number > 0 && clue[y] !== number) break;
        number = number || clue[y];
        if (number > 0 && run >= number) break;
        run++;
      }
      longest = Math.max(longest, run);
    }
  }

  // Role and count literals (false where the clue, the border or the root rules it out).
  const linkable = (x: number, d: number, kind: number) => edgeOf[x * 4 + d] >= 0 && (dom[edgeOf[x * 4 + d]] & kind) !== 0;
  const roles = (allowed: (x: number, d: number) => boolean) =>
    Array.from({ length: cellCount }, (_, x) => [0, 1, 2, 3].map((d): number | boolean => allowed(x, d) && lit(solver.newVars(1))));
  const body = roles((x, d) => clue[x] >= 0 && linkable(x, d, BODY));
  const head = roles((x, d) => clue[x] <= 0 && (clue[x] === 0 || HEAD_SIDE[clue[x]] === d) && linkable(x, OPPOSITE[d], BODY));
  const trail = roles((x, d) => clue[x] === 0 && linkable(x, d, TRAIL));
  const firstCount = Array.from({ length: cellCount }, () => solver.newVars(longest));
  /** "The count of cell x is at least k." */
  const atLeast = (x: number, k: number): number | boolean => (k <= 0 ? true : k > longest ? false : lit(firstCount[x] + k - 1));
  const isLit = (q: number | boolean): q is number => typeof q === "number";

  for (let x = 0; x < cellCount && ok; x++) {
    for (let k = 1; k < longest; k++) clause(not(atLeast(x, k + 1)), atLeast(x, k));
    ok = exactly(solver, [...body[x], ...head[x], ...trail[x]].filter(isLit), 1) && ok;

    /** Under the roles in `when`, count(x) = count(y) + shift. */
    const tie = (when: (number | boolean)[], y: number, shift: number) => {
      const off = when.map(not);
      for (let k = 0; k <= longest + 1; k++) {
        clause(...off, not(atLeast(x, k + shift)), atLeast(y, k));
        clause(...off, atLeast(x, k + shift), not(atLeast(y, k)));
      }
    };
    for (let d = 0; d < 4; d++) {
      const back = next(x, OPPOSITE[d]);
      const front = next(x, d);
      if (body[x][d] !== false) {
        clause(not(body[x][d]), body[front][d], head[front][d]);
        clause(not(body[x][d]), atLeast(x, 1));
        const more = back < 0 ? false : body[back][d];
        clause(not(body[x][d]), more, not(atLeast(x, 2)));
        if (more !== false) tie([body[x][d], more], back, 1);
      }
      if (head[x][d] !== false) {
        clause(not(head[x][d]), body[back][d]);
        tie([head[x][d]], back, 0);
      }
      if (trail[x][d] !== false) {
        for (const b of body[front]) clause(not(trail[x][d]), not(b));
        clause(not(trail[x][d]), atLeast(front, 1));
        tie([trail[x][d]], front, -1);
      }
    }
    // A head or trail cell with steps left goes on to exactly one next cell.
    const onward: number[] = [];
    for (let d = 0; d < 4; d++) {
      const y = next(x, d);
      const q = y < 0 ? false : trail[y][OPPOSITE[d]];
      if (isLit(q)) onward.push(q);
    }
    clause(not(atLeast(x, 1)), ...body[x], ...onward);
    for (let i = 0; i < onward.length; i++) for (let j = 0; j < i; j++) clause(onward[i] ^ 1, onward[j] ^ 1);
  }

  // What the root decided about each link.
  for (let e = 0; e < edgeCount && ok; e++) {
    const [a, b] = [ends[2 * e], ends[2 * e + 1]];
    const d = b === a + 1 && e < spec.hCount ? 3 : 1;
    const kinds: [number, (number | boolean)[]][] = [
      [BODY, [body[a][d], body[b][OPPOSITE[d]]]],
      [TRAIL, [trail[a][d], trail[b][OPPOSITE[d]]]],
    ];
    for (const [kind, on] of kinds) {
      if (dom[e] === kind) clause(...on);
      else if (!(dom[e] & kind)) for (const q of on) clause(not(q));
    }
    if (!(dom[e] & NONE)) clause(...kinds[0][1], ...kinds[1][1]);
  }

  // Numbers: one placement of the body (its k cells, the head past one end).
  for (let x = 0; x < cellCount && ok; x++) {
    const k = clue[x];
    if (k <= 0) continue;
    const placements: number[] = [];
    for (let d = 0; d < 4; d++) {
      const own: number[] = [];
      for (let ahead = 0; ahead < k; ahead++) {
        // `ahead` body cells between x and the head on side d.
        const cells: number[] = [];
        let y = x;
        for (let i = 0; i < ahead && y >= 0; i++) y = next(y, d);
        const tip = y < 0 ? -1 : next(y, d);
        for (let i = 0; i < k && y >= 0; i++) {
          cells.push(y);
          y = next(y, OPPOSITE[d]);
        }
        if (tip < 0 || cells.length < k || head[tip][d] === false) continue;
        if (cells.some((c) => body[c][d] === false || (clue[c] > 0 && clue[c] !== k))) continue;
        const p = lit(solver.newVars(1));
        own.push(p);
        clause(p ^ 1, head[tip][d]);
        for (const c of cells) clause(p ^ 1, body[c][d]);
        if (y >= 0) clause(p ^ 1, not(body[y][d]));
        clause(p ^ 1, atLeast(tip, k));
        clause(p ^ 1, not(atLeast(tip, k + 1)));
      }
      clause(not(body[x][d]), ...own);
      placements.push(...own);
    }
    clause(...placements);
  }
  if (!ok) return { verdict: "none", solution: null };

  try {
    if (!solver.solve(deadline)) return { verdict: "none", solution: null };
    const on = (q: number | boolean) => isLit(q) && solver.value(q >> 1);
    const links = new Int8Array(edgeCount).fill(NONE);
    const block: number[] = [];
    for (let x = 0; x < cellCount; x++) {
      for (let d = 0; d < 4; d++) {
        if (on(body[x][d])) links[edgeOf[x * 4 + d]] = BODY;
        if (on(trail[x][d])) links[edgeOf[x * 4 + d]] = TRAIL;
        for (const q of [body[x][d], head[x][d], trail[x][d]]) if (isLit(q) && on(q)) block.push(q ^ 1);
      }
    }
    const solution = root.withLinks(links);
    if (!solution.isSolved()) throw new Error("pencils: the SAT model is not a solution");
    clause(...block);
    if (ok && solver.solve(deadline)) return { verdict: "multiple", solution: null };
    return { verdict: "unique", solution: solution.solution() };
  } catch (err) {
    if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
    throw err;
  }
}
