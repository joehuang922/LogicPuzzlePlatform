import { SearchBudget } from "../../drivers";
import { asFound, classifySat, joined } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { neighbours, toRows } from "../shading/rooms";

/** Canonical Heyamaru: rectangular rooms, a clue is the room's circle total. */
export interface HeyamaruCanon {
  width: number;
  height: number;
  rooms: { r: number; c: number; w: number; h: number; clue: number | null }[];
}

/** Per cell "has a circle" and "it is a double one"; the plain cells hang together, lazily. */
export function classifyHeyamaru({ width, height, rooms }: HeyamaruCanon, budget?: SearchBudget, options?: SatOptions) {
  return classifySat<{ states: number[][] }>((cnf) => {
    const near = neighbours(height, width);
    const circle = near.map(cnf.fresh);
    const double = near.map(cnf.fresh);
    const plain = circle.map((q) => q ^ 1);
    near.forEach((to, x) => {
      cnf.clause(double[x] ^ 1, circle[x]);
      for (const y of to) if (y < x) cnf.clause(circle[x] ^ 1, circle[y] ^ 1);
      // Two doubles in a line have a circle between them. Asked of the nearest two, it is a single one.
      for (const [step, length] of [[1, width - (x % width)], [width, height - Math.floor(x / width)]]) {
        const between: number[] = [];
        for (let i = 1; i < length; i++) {
          cnf.clause(double[x] ^ 1, double[x + i * step] ^ 1, ...between);
          between.push(circle[x + i * step]);
        }
      }
    });
    for (const { r, c, w, h, clue } of rooms) {
      if (clue === null || clue === undefined) continue;
      const inside = Array.from({ length: w * h }, (_, i) => (r + Math.floor(i / w)) * width + c + (i % w));
      cnf.exactly(clue, inside.flatMap((x) => [circle[x], double[x]]));
    }
    return () => {
      if (!joined(cnf, plain, near)) return null;
      const states = circle.map((q, x) => (cnf.on(double[x]) ? 2 : Number(cnf.on(q))));
      return { solution: { states: toRows(states, width) }, key: asFound(cnf, [...circle, ...double]) };
    };
  }, budget, options);
}
