import { SearchBudget } from "../../drivers";
import { classifySat, oneLoop } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { noneOrTwo } from "../loop/segments";

/** Canonical Whimsical Knight: dots, gray cells between them, clues in doubled coordinates. */
export interface WhimsicalKnightCanon {
  rows: number;
  cols: number;
  gray: number[][];
  circles: { dr: number; dc: number }[];
  squares: { dr: number; dc: number }[];
}

type Segment = [number[], number[]];

/** Do two segments cross? Neither ever passes through a dot, so ends don't count. */
export function crosses([a, b]: Segment, [c, d]: Segment): boolean {
  const side = (p: number[], q: number[], x: number[]) =>
    Math.sign((q[0] - p[0]) * (x[1] - p[1]) - (q[1] - p[1]) * (x[0] - p[0]));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/** Every segment the gray cells allow, the smaller dot first, in the answer's order. */
export function segmentsOf({ rows, cols, gray }: WhimsicalKnightCanon): Segment[] {
  const out: Segment[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      for (const [dr, dc] of [[0, 1], [1, -2], [1, 0], [1, 2], [2, -1], [2, 1]]) {
        const [y, x] = [r + dr, c + dc];
        if (y >= rows || x < 0 || x >= cols) continue;
        // The cells of the 1 x 2 rectangle a knight's move spans; none beside a plain step.
        const left = Math.min(c, x);
        const open = dr + Math.abs(dc) === 1 || gray.slice(r, y).every((row) => !row.slice(left, left + Math.abs(dc)).some(Boolean));
        if (open) out.push([[r, c], [y, x]]);
      }
    }
  }
  return out;
}

/** A variable per segment, two of them or none at every dot. One loop is enforced lazily. */
export function classifyWhimsicalKnight(canon: WhimsicalKnightCanon, budget?: SearchBudget, options?: SatOptions) {
  return classifySat<{ segments: Segment[] }>((cnf) => {
    const { rows, cols, circles, squares } = canon;
    const segments = segmentsOf(canon);
    const line = segments.map(cnf.fresh);
    const id = ([r, c]: number[]) => r * cols + c;
    /** Dot -> the segments at it, and the way each leaves. */
    const at: { q: number; way: number[] }[][] = Array.from({ length: rows * cols }, () => []);
    segments.forEach(([a, b], s) => {
      at[id(a)].push({ q: line[s], way: [b[0] - a[0], b[1] - a[1]] });
      at[id(b)].push({ q: line[s], way: [a[0] - b[0], a[1] - b[1]] });
      segments.slice(0, s).forEach((other, t) => crosses(other, segments[s]) && cnf.clause(line[s] ^ 1, line[t] ^ 1));
    });
    const used = at.map((here) => {
      noneOrTwo(cnf.clause, here.map(({ q }) => q));
      return cnf.any(here.map(({ q }) => q));
    });
    cnf.clause(...line);
    /** At this dot the loop's two ways out fit together. */
    const pairs = (dot: number, fit: (a: number[], b: number[]) => boolean) => {
      cnf.clause(used[dot]);
      for (const { q, way } of at[dot]) cnf.clause(q ^ 1, ...at[dot].filter((o) => fit(way, o.way)).map((o) => o.q));
    };
    for (const { dr, dc } of circles) {
      if (dr % 2 === 0 && dc % 2 === 0) pairs(id([dr / 2, dc / 2]), (a, b) => a[0] === -b[0] && a[1] === -b[1]);
      else cnf.clause(...segments.flatMap(([a, b], s) => (a[0] + b[0] === dr && a[1] + b[1] === dc ? [line[s]] : [])));
    }
    for (const { dr, dc } of squares) pairs(id([dr / 2, dc / 2]), (a, b) => a[0] * b[0] + a[1] * b[1] === 0);

    const ends = segments.map(([a, b]): [number, number] => [id(a), id(b)]);
    return () => {
      if (!oneLoop(cnf, ends, line, used)) return null;
      return { solution: { segments: segments.filter((_, s) => cnf.on(line[s])) }, key: line.filter(cnf.on) };
    };
  }, budget, options);
}
