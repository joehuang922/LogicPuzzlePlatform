import { SearchBudget } from "../../drivers";
import { asFound, classifySat, joined } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { neighbours, toRows } from "../shading/rooms";

export interface YajisanKazusanClue {
  dir: "up" | "down" | "left" | "right";
  num: number;
}

/** Canonical Yajisan-Kazusan: null a cell without a clue. */
export interface YajisanKazusanCanon {
  cells: (YajisanKazusanClue | null)[][];
}

const STEP = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };

/**
 * A variable per cell, "unshaded". A clue counts the shaded cells of its line, unless its own
 * cell is shaded. That the unshaded cells are one area is enforced lazily (`joined`).
 */
export function classifyYajisanKazusan({ cells }: YajisanKazusanCanon, budget?: SearchBudget, options?: SatOptions) {
  const [rows, cols] = [cells.length, cells[0].length];
  return classifySat<{ states: number[][] }>((cnf) => {
    const near = neighbours(rows, cols);
    const open = near.map(cnf.fresh);
    near.forEach((to, x) => {
      for (const y of to) if (y > x) cnf.clause(open[x], open[y]);
    });
    cells.forEach((row, r) =>
      row.forEach((clue, c) => {
        if (!clue) return;
        cnf.checkTime();
        const [dr, dc] = STEP[clue.dir];
        const shaded: number[] = [];
        for (let y = r + dr, x = c + dc; y >= 0 && y < rows && x >= 0 && x < cols; y += dr, x += dc) {
          shaded.push(open[y * cols + x] ^ 1);
        }
        cnf.exactly(clue.num, shaded, open[r * cols + c] ^ 1);
      }),
    );
    return () => {
      if (!joined(cnf, open, near)) return null;
      return { solution: { states: toRows(open.map((q) => Number(!cnf.on(q))), cols) }, key: asFound(cnf, open) };
    };
  }, budget, options);
}
