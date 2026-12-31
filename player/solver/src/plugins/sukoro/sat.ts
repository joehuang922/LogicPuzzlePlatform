import { SearchBudget } from "../../drivers";
import { asFound, classifySat, joined } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { neighbours, toRows } from "../shading/rooms";

/** Canonical Sukoro: 0 no given, 1-4 a given. */
export interface SukoroCanon {
  cells: number[][];
}

const NUMBERS = [1, 2, 3, 4];

/**
 * A variable per cell, "holds a number", and one per cell and number. A cell that holds n has
 * exactly n neighbours that hold a number, so which cells hold one settles every number, and
 * those variables alone tell answers apart. That the numbers are one group is enforced
 * lazily (`joined`).
 */
export function classifySukoro({ cells }: SukoroCanon, budget?: SearchBudget, options?: SatOptions) {
  const [rows, cols] = [cells.length, cells[0].length];
  return classifySat<{ numbers: number[][] }>((cnf) => {
    const near = neighbours(rows, cols);
    const filled = near.map(cnf.fresh);
    /** is[x][n]: cell x holds n (index 0 unused). */
    const is = near.map(() => [-1, ...NUMBERS.map(cnf.fresh)]);
    cnf.clause(...filled);
    near.forEach((to, x) => {
      cnf.checkTime();
      const around = to.map((y) => filled[y]);
      cnf.clause(filled[x] ^ 1, ...is[x].slice(1));
      for (const n of NUMBERS) {
        const not = is[x][n] ^ 1;
        cnf.clause(not, filled[x]);
        cnf.atLeast(n, around, not);
        cnf.atMost(n, around, not);
        for (const y of to) if (y > x) cnf.clause(not, is[y][n] ^ 1);
      }
      const given = cells[Math.floor(x / cols)][x % cols];
      if (given > 0) cnf.clause(is[x][given]);
    });
    return () => {
      if (!joined(cnf, filled, near)) return null;
      const numbers = is.map((of) => NUMBERS.find((n) => cnf.on(of[n])) ?? 0);
      return { solution: { numbers: toRows(numbers, cols) }, key: asFound(cnf, filled) };
    };
  }, budget, options);
}
