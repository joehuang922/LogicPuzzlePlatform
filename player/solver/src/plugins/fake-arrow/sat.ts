import { SearchBudget } from "../../drivers";
import { asFound, classifySat, oneLoop } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { LoopSolution, segmentsOf, toEdges } from "../loop/segments";
import { neighbours, roomsOf, toRows } from "../shading/rooms";

/** Canonical Fake Arrow: 0 empty, 1-4 an arrow pointing up / right / down / left, and the rooms' walls. */
export interface FakeArrowCanon {
  cells: number[][];
  grids: { h: number[][]; v: number[][] };
}

export type FakeArrowSolution = LoopSolution & { fakes: number[][] };

/**
 * A variable per segment and per way along it, so that the loop has a direction, and one per
 * arrow that says it is fake. An arrow is true exactly when the loop comes in from behind it
 * and goes on ahead. One loop is enforced lazily.
 */
export function classifyFakeArrow({ cells, grids }: FakeArrowCanon, budget?: SearchBudget, options?: SatOptions) {
  const [rows, cols] = [cells.length, cells[0].length];
  const board = segmentsOf(rows, cols);
  const arrows = cells.flat();
  return classifySat<FakeArrowSolution>((cnf) => {
    const line = board.segments.map(cnf.fresh);
    // Way 0 goes from the segment's first cell to its second.
    const way = line.map((q) => {
      const both = [cnf.fresh(), cnf.fresh()];
      cnf.exactlyOne([...both, q ^ 1]);
      return both;
    });
    /** The loop leaves (or, with `into`, enters) cell x on its side d; undefined at the border. */
    const at = (x: number, d: number, into: boolean): number | undefined => {
      const s = board.rays[x][d][0];
      return s === undefined ? undefined : way[s][Number((board.segments[s][0] === x) === into)];
    };
    const used = arrows.map((_, x) => {
      const [out, into] = [false, true].map((i) => [0, 1, 2, 3].flatMap((d) => at(x, d, i) ?? []));
      cnf.atMost(1, out);
      cnf.atMost(1, into);
      for (const q of out) cnf.clause(q ^ 1, ...into);
      for (const q of into) cnf.clause(q ^ 1, ...out);
      return cnf.any(out);
    });
    cnf.clause(...line);

    const near = neighbours(rows, cols);
    const fake = arrows.map(cnf.fresh);
    arrows.forEach((v, x) => {
      if (v === 0) return cnf.clause(fake[x] ^ 1);
      const [ahead, behind] = [at(x, v - 1, false), at(x, (v + 1) % 4, true)];
      if (ahead === undefined || behind === undefined) cnf.clause(fake[x]);
      else {
        cnf.clause(fake[x], ahead);
        cnf.clause(fake[x], behind);
        cnf.clause(fake[x] ^ 1, ahead ^ 1, behind ^ 1);
      }
      for (const y of near[x]) if (y < x) cnf.clause(fake[x] ^ 1, fake[y] ^ 1);
    });
    for (const room of roomsOf(rows, cols, grids).rooms) cnf.exactlyOne(room.flatMap((x) => (arrows[x] ? [fake[x]] : [])));

    return () => {
      if (!oneLoop(cnf, board.segments, line, used)) return null;
      const fakes = toRows(fake.map((q) => Number(cnf.on(q))), cols);
      // Without a true arrow the loop may run either way: the same answer, so not in the key.
      return { solution: { ...toEdges(board, (s) => cnf.on(line[s])), fakes }, key: asFound(cnf, [...line, ...fake]) };
    };
  }, budget, options);
}
