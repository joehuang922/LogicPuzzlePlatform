import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { SatOptions, SatSolver, lit } from "../../sat/solver";
import { FillominoCanon, FillominoModel, FillominoSolution, MAX_VALUE, wallsOf } from "./model";

/** Groups up to this many cells get their clauses up front, larger ones when a model breaks one. */
const EAGER_CELLS = 3;

/**
 * Fillomino's gate: one round of the native model's propagation, then a SAT encoding, for
 * the giant boards where probing every cell at every guess takes longer than the gate has.
 *
 *  - One variable per undecided cell and number it can still take; a cell takes exactly one.
 *  - Too small: a connected group of fewer than v cells holding v has another v beside it.
 *  - Too big: no v+1 connected cells all hold v.
 *
 * There are far too many groups to list, so only the smallest are written out; the rest
 * are added when a model breaks them.
 *
 * Numbers above the largest clue only occur in rooms without a clue, and there are dozens
 * of them per open cell. They share one value, "big": a group of big cells must have more
 * cells than the largest clue, and its size is then its number. One big group can stand for
 * several ways to split the same cells, so an answer holding one large enough to split is
 * checked again with every other cell filled in and each number on its own (`exact`).
 *
 * Uniqueness: find an answer, block it, solve again.
 */
export function classifyFillomino(
  canon: FillominoCanon,
  budget?: SearchBudget,
  satOptions?: SatOptions,
  exact = false
): { verdict: Verdict; solution: FillominoSolution | null } {
  const deadline = budget?.deadline;
  const root = FillominoModel.fromCanon(canon, { probe: false });
  if (root.isDead()) return { verdict: "none", solution: null };
  if (root.isSolved()) return { verdict: "unique", solution: root.solution() };

  const { rows, cols, cellCount, neighbours } = root.layout;
  const maxClue = canon.cells.reduce((m, row) => row.reduce((a, b) => Math.max(a, b), m), 0);
  const big = exact ? Infinity : maxClue + 1 + Number(maxClue === 0);

  const solver = new SatSolver(satOptions);
  let ok = true;
  /** For each cell, the literal "holds v" of every v it can take; true once it's settled. */
  const holds = Array.from({ length: cellCount }, (_, x) => {
    const values = [...new Set(root.values(x).map((v) => Math.min(v, big)))];
    return new Map(values.map((v): [number, number | true] => [v, values.length === 1 ? true : lit(solver.newVars(1))]));
  });
  for (const options of holds) {
    if (options.size === 1) continue;
    const qs = [...options.values()] as number[];
    ok = ok && solver.addClause(qs);
    for (let i = 0; i < qs.length; i++) for (let j = 0; j < i; j++) ok = ok && solver.addClause([qs[i] ^ 1, qs[j] ^ 1]);
  }

  /** The cells of `group` don't all hold v, unless a cell of `exits` does too. */
  const forbid = (v: number, group: number[], exits: Iterable<number>) => {
    const c: number[] = [];
    for (const x of group) {
      const q = holds[x].get(v);
      if (q === undefined) return;
      if (q !== true) c.push(q ^ 1);
    }
    for (const x of exits) {
      const q = holds[x].get(v);
      if (q === true) return;
      if (q !== undefined) c.push(q);
    }
    ok = ok && solver.addClause(c);
  };
  const around = (group: number[]): Set<number> => {
    const out = new Set<number>();
    for (const x of group) for (const y of neighbours[x]) out.add(y);
    for (const x of group) out.delete(x);
    return out;
  };

  const checkTime = () => {
    if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(solver.conflicts);
  };

  const writeSmallGroups = () => {
    for (let x = 0; x < cellCount; x++) {
      checkTime();
      for (const v of holds[x].keys()) {
        // Groups whose first cell is x, grown a cell at a time.
        const seen = new Set<string>();
        const grow = (group: number[]) => {
          const key = [...group].sort((a, b) => a - b).join();
          if (seen.has(key)) return;
          seen.add(key);
          if (group.length > v) return v === big ? undefined : forbid(v, group, []);
          const exits = around(group);
          if (group.length < v) forbid(v, group, exits);
          if (group.length < EAGER_CELLS) for (const y of exits) if (y > x && holds[y].has(v)) grow([...group, y]);
        };
        grow([x]);
      }
    }
  };

  /** `size` connected cells of the group around `start` in the model `value`. */
  const connectedPart = (value: Int32Array, start: number, size: number): number[] => {
    const part = [start];
    const seen = new Set(part);
    for (let i = 0; i < part.length; i++) {
      for (const y of neighbours[part[i]]) {
        if (value[y] !== value[start] || seen.has(y)) continue;
        if (part.length === size) return part;
        seen.add(y);
        part.push(y);
      }
    }
    return part;
  };

  /**
   * The next answer, or null: `value` as the encoding has it (big groups as `big`),
   * `numbers` with every group's real number.
   */
  const nextAnswer = (): { value: Int32Array; numbers: Int32Array } | null => {
    while (ok) {
      checkTime();
      if (!solver.solve(deadline)) return null;
      const value = Int32Array.from(holds, (options) => {
        for (const [v, q] of options) if (q === true || solver.value(q >> 1)) return v;
        throw new Error("a cell without a number in the model");
      });
      const numbers = new Int32Array(cellCount);
      let broken = false;
      let whole = false;
      for (let s = 0; s < cellCount; s++) {
        if (numbers[s]) continue;
        const v = value[s];
        const group = connectedPart(value, s, cellCount);
        for (const x of group) numbers[x] = group.length;
        whole = group.length === cellCount;
        if (group.length === v || (v === big && group.length > v)) continue;
        broken = true;
        if (group.length < v) forbid(v, group, around(group));
        else for (const x of new Set([s, group[group.length >> 1], group[group.length - 1]])) forbid(v, connectedPart(value, x, v + 1), []);
      }
      if (broken) continue;
      if (!whole) return { value, numbers };
      block(value); // one room is no answer: the completion check wants a wall
    }
    return null;
  };
  const block = (value: Int32Array) => {
    const c: number[] = [];
    holds.forEach((options, x) => {
      const q = options.get(value[x])!;
      if (q !== true) c.push(q ^ 1);
    });
    ok = ok && solver.addClause(c);
  };

  try {
    writeSmallGroups();
    const first = nextAnswer();
    if (first) block(first.value);
    if (first && nextAnswer()) return { verdict: "multiple", solution: null };
    // Without clues the whole board can be one big group, which is no answer itself but may
    // split into some: short of two answers, such a board needs the numbers apart.
    if (maxClue === 0 && !exact) return classifyFillomino(canon, budget, satOptions, true);
    if (!first) return { verdict: "none", solution: null };

    // Any other answer has the same big cells, split into rooms of at least `big` each.
    const { value, numbers } = first;
    if (value.some((v, x) => v === big && numbers[x] >= 2 * big)) {
      const rest = canon.cells.map((row, r) => row.map((_, c) => (value[r * cols + c] === big ? 0 : value[r * cols + c])));
      const { verdict } = classifyFillomino({ cells: rest }, budget, satOptions, true);
      // The exact check knows numbers up to MAX_VALUE only, so it can miss `first` itself.
      const beyond = numbers.some((v) => v > MAX_VALUE);
      if (verdict === "multiple" || (verdict === "unique" && beyond)) return { verdict: "multiple", solution: null };
      if (verdict !== "unique") return { verdict: "unknown", solution: null };
    }
    return { verdict: "unique", solution: wallsOf(numbers, rows, cols) };
  } catch (err) {
    if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
    throw err;
  }
}
