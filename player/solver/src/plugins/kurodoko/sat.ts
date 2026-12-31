import { SearchBudget } from "../../drivers";
import { asFound, classifySat, joined } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { neighbours, toRows } from "../shading/rooms";

/** Canonical Kurodoko: 0 an empty cell, n > 0 a clue. */
export interface KurodokoCanon {
  cells: number[][];
}

/**
 * A variable per cell, "unshaded", and one per clue and cell in line with it, "the clue sees
 * this cell": it is unshaded and so is every cell between. A clue sees exactly its number
 * less its own cell. That the unshaded cells are one area is enforced lazily (`joined`).
 */
export function classifyKurodoko({ cells }: KurodokoCanon, budget?: SearchBudget, options?: SatOptions) {
  const [rows, cols] = [cells.length, cells[0].length];
  return classifySat<{ states: number[][] }>((cnf) => {
    const near = neighbours(rows, cols);
    const open = near.map(cnf.fresh);
    near.forEach((to, x) => {
      for (const y of to) if (y > x) cnf.clause(open[x], open[y]);
    });
    cells.forEach((row, r) =>
      row.forEach((clue, c) => {
        if (clue === 0) return;
        cnf.checkTime();
        cnf.clause(open[r * cols + c]);
        const seen: number[] = [];
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          let before: number | null = null;
          for (let y = r + dr, x = c + dc; y >= 0 && y < rows && x >= 0 && x < cols; y += dr, x += dc) {
            const here = open[y * cols + x];
            const sees = cnf.fresh();
            cnf.clause(sees ^ 1, here);
            if (before === null) cnf.clause(sees, here ^ 1);
            else {
              cnf.clause(sees ^ 1, before);
              cnf.clause(sees, here ^ 1, before ^ 1);
            }
            seen.push(sees);
            before = sees;
          }
        }
        cnf.exactly(clue - 1, seen);
      }),
    );
    return () => {
      if (!joined(cnf, open, near)) return null;
      return { solution: { states: toRows(open.map((q) => Number(!cnf.on(q))), cols) }, key: asFound(cnf, open) };
    };
  }, budget, options);
}
