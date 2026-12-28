import { describe } from "vitest";
import { validateDoubleLRing } from "../../../../frontend/src/components/doubleLRingRules";
import { agreesWithBruteForce } from "../../testing/bruteForce";
import { allLoops, edgesOf } from "../../testing/loops";
import { gateSolvesSamples } from "../../testing/samples";
import { LoopSolution } from "../loop/segments";
import { classifyDoubleLRing } from "./sat";

/** Every drawing of two loops that share no segment and only cross each other. */
function pairs(rows: number, cols: number): LoopSolution[] {
  const empty = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  const loops = allLoops(rows, cols).map((loop) => edgesOf(rows, cols, loop).edges);
  const add = (a: number[][], b: number[][]) => a.map((row, r) => row.map((q, c) => q + b[r][c]));
  const drawings = loops.flatMap((a, i) =>
    loops.slice(0, i).flatMap((b) => {
      const edges = { h: add(a.h, b.h), v: add(a.v, b.v) };
      const apart = !edges.h.some((row) => row.includes(2)) && !edges.v.some((row) => row.includes(2));
      return apart && validateDoubleLRing(empty, edges) ? [{ edges }] : [];
    }),
  );
  // Loops that meet at two corners can be told apart in two ways: one drawing all the same.
  return [...new Map(drawings.map((answer) => [JSON.stringify(answer), answer])).values()];
}

describe("Double L-Ring", () => {
  const sizes = [[4, 4], [3, 6], [3, 5]].map(([rows, cols]) => ({ rows, cols, all: pairs(rows, cols) }));

  agreesWithBruteForce("random boards", { boards: 1500, seed: 68 }, classifyDoubleLRing, ({ rand, pick }) => {
    const { rows, cols, all } = sizes[pick(3)];
    const { edges } = all[pick(all.length)];
    const cells = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const share = [0.3, 0.6, 1][pick(3)];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rand() < 0.01) cells[r][c] = 1 + pick(4);
        for (const arrow of rand() < share ? [1, 2, 3, 4] : []) {
          const one = cells.map((row, y) => row.map((_, x) => (y === r && x === c ? arrow : 0)));
          if (validateDoubleLRing(one, edges)) cells[r][c] = arrow;
        }
      }
    }
    return { canon: { cells }, answers: all.filter((answer) => validateDoubleLRing(cells, answer.edges)) };
  });

  gateSolvesSamples(68, "double-l-ring");
});
