import { SearchBudget } from "../../drivers";
import { classifySat } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { neighbours, roomsOf } from "../shading/rooms";

/** Canonical Dumbbell: 0 no number, n >= 1 the length of the room's dumbbell. */
export interface DumbbellCanon {
  cells: number[][];
  grids: { h: number[][]; v: number[][] };
}

/** A variable per dumbbell a room could have, by its two ends; one per room. */
export function classifyDumbbell({ cells, grids }: DumbbellCanon, budget?: SearchBudget, options?: SatOptions) {
  const [rows, cols] = [cells.length, cells[0].length];
  const board = cells.flat();
  return classifySat<{ dumbbells: number[][] }>((cnf) => {
    const near = neighbours(rows, cols);
    const covers: number[][] = board.map(() => []);
    const circle = board.map(cnf.fresh);
    const placed: { ends: number[]; q: number }[] = [];
    for (const room of roomsOf(rows, cols, grids).rooms) {
      cnf.checkTime();
      const length = room.map((x) => board[x]).find((v) => v > 0);
      const own: number[] = [];
      for (const a of room) {
        for (const b of room) {
          const step = Math.floor(a / cols) === Math.floor(b / cols) ? 1 : cols;
          const count = (b - a) / step + 1;
          if (b <= a || (b - a) % step !== 0 || count < 3 || (length !== undefined && count !== length)) continue;
          const q = cnf.fresh();
          own.push(q);
          placed.push({ ends: [a, b], q });
          cnf.clause(q ^ 1, circle[a]);
          cnf.clause(q ^ 1, circle[b]);
          for (let x = a; x <= b; x += step) covers[x].push(q);
        }
      }
      cnf.exactlyOne(own);
    }
    covers.forEach((all, x) => {
      all.forEach((q, i) => all.slice(0, i).forEach((p) => cnf.clause(q ^ 1, p ^ 1)));
      for (const y of near[x]) if (y < x) cnf.clause(circle[x] ^ 1, circle[y] ^ 1);
    });
    return () => {
      const found = placed.filter(({ q }) => cnf.on(q));
      const dumbbells = found.map(({ ends }) => ends).sort((a, b) => a[0] - b[0]);
      const at = (x: number) => [Math.floor(x / cols), x % cols];
      return { solution: { dumbbells: dumbbells.map((ends) => ends.flatMap(at)) }, key: found.map(({ q }) => q) };
    };
  }, budget, options);
}
