import { SearchBudget } from "../../drivers";
import { asFound, classifySat } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";

interface Lines {
  h: number[][];
  v: number[][];
}

/** Canonical Dot Plate: dots on the (rows + 1) x (cols + 1) grid points, and the given lines. */
export interface DotPlateCanon {
  dots: number[][];
  grids: Lines;
}

/**
 * A variable per line between two cells. A line must part two blocks: when a way round it
 * is open, a clause says that something on that way is a line too, and it is solved again.
 * With no line inside a block, four cells round a point are one 2x2 square exactly when the
 * point has no line, and a rectangle without such a square is one cell wide.
 */
export function classifyDotPlate({ dots, grids }: DotPlateCanon, budget?: SearchBudget, options?: SatOptions) {
  const [rows, cols] = [dots.length - 1, dots[0].length - 1];
  return classifySat<{ grids: Lines }>((cnf) => {
    // Lines under / right of a cell; the border is always there.
    const border = cnf.fresh();
    cnf.clause(border);
    const h = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: cols }, () => (r % rows ? cnf.fresh() : border)));
    const v = Array.from({ length: rows }, () => Array.from({ length: cols + 1 }, (_, c) => (c % cols ? cnf.fresh() : border)));
    grids.h.forEach((row, r) => row.forEach((given, c) => given && cnf.clause(h[r + 1][c])));
    grids.v.forEach((row, r) => row.forEach((given, c) => given && cnf.clause(v[r][c + 1])));
    dots.forEach((row, r) =>
      row.forEach((dot, c) => {
        const lines = [h[r][c - 1], h[r][c], v[r - 1]?.[c], v[r]?.[c]].filter((q) => q !== undefined);
        if (dot) cnf.exactly(3, lines);
        if (lines.length === 4) cnf.atLeast(2, lines);
      }),
    );
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // The strips of cells going right, then down: some side open, or a line across.
        const sides = [h[r][c], h[r + 1][c], v[r][c]];
        const across: number[] = [];
        for (let end = c; end < cols; end++) {
          if (end > c) sides.push(h[r][end], h[r + 1][end]);
          cnf.clause(...[...sides, v[r][end + 1]].map((q) => q ^ 1), ...across);
          across.push(v[r][end + 1]);
        }
        const edges = [v[r][c], v[r][c + 1], h[r][c]];
        const along: number[] = [];
        for (let end = r; end < rows; end++) {
          if (end > r) {
            edges.push(v[end][c], v[end][c + 1]);
            cnf.clause(...[...edges, h[end + 1][c]].map((q) => q ^ 1), ...along);
          }
          along.push(h[end + 1][c]);
        }
      }
    }

    const between = (x: number, d: number) => {
      const [r, c] = [Math.floor(x / cols), x % cols];
      return [h[r][c], v[r][c + 1], h[r + 1][c], v[r][c]][d];
    };
    const step = [-cols, 1, cols, -1];
    return () => {
      const block = new Array<number>(rows * cols).fill(-1);
      const parent = new Map<number, { from: number; q: number }>();
      const depth = new Array<number>(rows * cols).fill(0);
      block.forEach((_, start) => {
        if (block[start] >= 0) return;
        const queue = [start];
        block[start] = start;
        for (const x of queue) {
          step.forEach((move, d) => {
            const q = between(x, d);
            const y = x + move;
            if (cnf.on(q) || block[y] >= 0) return;
            block[y] = start;
            depth[y] = depth[x] + 1;
            parent.set(y, { from: x, q });
            queue.push(y);
          });
        }
      });
      let fits = true;
      block.forEach((_, x) => {
        for (const d of [1, 2]) {
          const q = between(x, d);
          if (q === border || !cnf.on(q) || block[x] !== block[x + step[d]]) continue;
          fits = false;
          const way: number[] = [];
          let [a, b] = [x, x + step[d]];
          while (a !== b) {
            if (depth[a] < depth[b]) [a, b] = [b, a];
            const { from, q: open } = parent.get(a)!;
            way.push(open);
            a = from;
          }
          cnf.clause(q ^ 1, ...way);
        }
      });
      if (!fits) return null;
      const inner = { h: h.slice(1, -1), v: v.map((row) => row.slice(1, -1)) };
      const drawn = (lines: number[][]) => lines.map((row) => row.map((q) => Number(cnf.on(q))));
      return { solution: { grids: { h: drawn(inner.h), v: drawn(inner.v) } }, key: asFound(cnf, [...inner.h, ...inner.v].flat()) };
    };
  }, budget, options);
}
