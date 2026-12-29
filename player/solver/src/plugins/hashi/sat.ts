import { SearchBudget } from "../../drivers";
import { asFound, classifySat, groupsOf } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";

/** Canonical Hashi: 0 no island, 1-8 an island with that number. */
export interface HashiCanon {
  cells: number[][];
}

/** Bridges on every segment to the right of / below a point. */
export interface HashiSolution {
  bridges: { h: number[][]; v: number[][] };
}

/** Two variables per pair of islands that see each other: a bridge, and a second one. */
export function classifyHashi({ cells }: HashiCanon, budget?: SearchBudget, options?: SatOptions) {
  const cols = cells[0].length;
  const board = cells.flat();
  return classifySat<HashiSolution>((cnf) => {
    const islands = board.flatMap((v, x) => (v > 0 ? [x] : []));
    const spans: { ends: [number, number]; between: number[]; one: number; two: number }[] = [];
    for (const x of islands) {
      for (const step of [1, cols]) {
        const between: number[] = [];
        let y = x + step;
        const inside = () => (step === 1 ? y % cols > 0 : y < board.length);
        for (; inside() && board[y] === 0; y += step) between.push(y);
        if (inside()) spans.push({ ends: [x, y], between, one: cnf.fresh(), two: cnf.fresh() });
      }
    }
    if (islands.length === 0) cnf.clause();
    const over = new Map<number, number>();
    for (const { ends, between, one, two } of spans) {
      cnf.clause(two ^ 1, one);
      if (ends[1] - ends[0] < cols) for (const x of between) over.set(x, one);
    }
    for (const { ends, between, one } of spans) {
      if (ends[1] - ends[0] < cols) continue;
      for (const x of between) if (over.has(x)) cnf.clause(one ^ 1, over.get(x)! ^ 1);
    }
    for (const x of islands) {
      cnf.exactly(board[x], spans.flatMap(({ ends, one, two }) => (ends.includes(x) ? [one, two] : [])));
    }
    return () => {
      const built = spans.filter(({ one }) => cnf.on(one));
      const groups = groupsOf(islands, (x) => built.flatMap(({ ends }) => (ends.includes(x) ? ends : [])));
      if (groups.length > 1) {
        for (const group of groups) {
          const inside = new Set(group);
          cnf.clause(...spans.flatMap(({ ends, one }) => (inside.has(ends[0]) !== inside.has(ends[1]) ? [one] : [])));
        }
        return null;
      }
      const h = cells.map(() => new Array<number>(cols - 1).fill(0));
      const v = cells.slice(1).map(() => new Array<number>(cols).fill(0));
      for (const { ends, between, two } of built) {
        const side = ends[1] - ends[0] < cols ? h : v;
        for (const x of [ends[0], ...between]) side[Math.floor(x / cols)][x % cols] = cnf.on(two) ? 2 : 1;
      }
      return { solution: { bridges: { h, v } }, key: asFound(cnf, spans.flatMap(({ one, two }) => [one, two])) };
    };
  }, budget, options);
}
