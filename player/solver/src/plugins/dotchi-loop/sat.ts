import { SearchBudget, Verdict } from "../../drivers";
import { classifySat } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { LoopSolution, noneOrTwo, segmentsOf } from "../loop/segments";
import { loopThrough } from "../loop/through";
import { roomsOf } from "../shading/rooms";

/** Canonical Dotchi Loop (schemas/canon/dotchi-loop.json). */
export interface DotchiLoopCanon {
  /** 0 = no circle, 1 = white, 2 = black. */
  cells: number[][];
  /** Room walls: h below a cell, v to its right. */
  grids: { h: number[][]; v: number[][] };
}

const [WHITE, BLACK] = [1, 2];

/**
 * A variable per segment, none or two of them at every cell, and one per room: "the loop goes
 * straight on the white circles here". A black circle has no segments. A white one has two; they
 * are opposite each other when its room's variable holds, and not when it doesn't.
 *
 * Being one loop is left to `loopThrough`.
 */
export function classifyDotchiLoop(
  { cells, grids }: DotchiLoopCanon,
  budget?: SearchBudget,
  options?: SatOptions,
): { verdict: Verdict; solution: LoopSolution | null } {
  const [rows, cols] = [cells.length, cells[0].length];
  const board = segmentsOf(rows, cols);
  const circle = cells.flat();

  return classifySat((cnf) => {
    const line = board.segments.map(cnf.fresh);
    /** The segments leaving cell x up, right, down and left; undefined at the border. */
    const around = board.rays.map((byDir) => byDir.map((ray): number | undefined => line[ray[0]]));
    const drawable = (sides: (number | undefined)[]) => sides.filter((q): q is number => q !== undefined);

    cnf.clause(...line);
    around.forEach((sides, x) => {
      const touching = drawable(sides);
      if (circle[x] === BLACK) for (const q of touching) cnf.clause(q ^ 1);
      else noneOrTwo(cnf.clause, touching);
      if (circle[x] === WHITE) cnf.clause(...touching);
    });

    for (const room of roomsOf(rows, cols, grids).rooms) {
      const straight = cnf.fresh();
      for (const x of room.filter((y) => circle[y] === WHITE)) {
        const [up, right, down, left] = around[x];
        for (const [a, b] of [[up, down], [down, up], [left, right], [right, left]]) {
          if (a !== undefined) cnf.clause(straight ^ 1, a ^ 1, ...drawable([b]));
          if (a !== undefined && b !== undefined) cnf.clause(straight, a ^ 1, b ^ 1);
        }
      }
    }

    const whites = circle.flatMap((kind, x) => (kind === WHITE ? [x] : []));
    return () => loopThrough(cnf, board, line, whites);
  }, budget, options);
}
