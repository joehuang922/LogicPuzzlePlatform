import { SearchBudget } from "../../drivers";
import { asFound, classifySat, joined } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { neighbours, toRows } from "../shading/rooms";

/** Canonical Staring Arrows 2: -1 a white cell, 0-4 a black one with that number, 5 a black one. */
export interface StaringArrows2Canon {
  cells: number[][];
}

/** A variable per pair of white cells that could hold two facing arrows, and per cell "has an arrow". */
export function classifyStaringArrows2({ cells }: StaringArrows2Canon, budget?: SearchBudget, options?: SatOptions) {
  const cols = cells[0].length;
  const board = cells.flat();
  return classifySat<{ arrows: number[][] }>((cnf) => {
    const near = neighbours(cells.length, cols);
    const arrow = board.map(cnf.fresh);
    const ends: number[][] = board.map(() => []);
    const pairs: { a: number; b: number; q: number }[] = [];
    board.forEach((v, a) => {
      if (v !== -1) return cnf.clause(arrow[a] ^ 1);
      cnf.checkTime();
      for (const step of [1, cols]) {
        const between: number[] = [];
        for (let b = a + step; b < board.length && (step > 1 || b % cols > 0) && board[b] === -1; b += step) {
          if (between.length > 0) {
            const q = cnf.fresh();
            pairs.push({ a, b, q });
            ends[a].push(q);
            ends[b].push(q);
            for (const x of between) cnf.clause(q ^ 1, arrow[x] ^ 1);
          }
          between.push(b);
        }
      }
    });
    board.forEach((v, x) => {
      if (v === -1) {
        cnf.clause(arrow[x] ^ 1, ...ends[x]);
        ends[x].forEach((q, i) => {
          cnf.clause(q ^ 1, arrow[x]);
          ends[x].slice(0, i).forEach((p) => cnf.clause(q ^ 1, p ^ 1));
        });
      } else if (v <= 4) cnf.exactly(v, near[x].map((y) => arrow[y]));
    });
    const free = arrow.map((q) => q ^ 1);
    const white = near.map((to, x) => (board[x] === -1 ? to.filter((y) => board[y] === -1) : []));
    // Black cells are never "free", so that they neither need joining nor join others.
    const open = free.map((q, x) => {
      if (board[x] === -1) return q;
      const never = cnf.fresh();
      cnf.clause(never ^ 1);
      return never;
    });
    return () => {
      if (!joined(cnf, open, white)) return null;
      const arrows = board.map(() => 0);
      for (const { a, b, q } of pairs) {
        if (cnf.on(q)) [arrows[a], arrows[b]] = b - a < cols && Math.floor(a / cols) === Math.floor(b / cols) ? [2, 4] : [3, 1];
      }
      return { solution: { arrows: toRows(arrows, cols) }, key: asFound(cnf, pairs.map(({ q }) => q)) };
    };
  }, budget, options);
}
