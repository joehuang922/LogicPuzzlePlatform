import { SearchBudget, Verdict } from "../../drivers";
import { classifySat } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { armLengths } from "../l-ring/sat";
import { LoopSolution, loopsOf, noneOrTwo, segmentsOf, toEdges } from "../loop/segments";

/** Dots in doubled coordinates: cell (r, c) has its centre at (2r + 1, 2c + 1). */
export interface MiddleLoopCanon {
  width: number;
  height: number;
  dots: { dr: number; dc: number }[];
}

const [UP, RIGHT, DOWN, LEFT] = [0, 1, 2, 3];

/**
 * A variable per segment, none or two of them at every cell. `longer(x, d, k)` says the line
 * runs straight from cell x in direction d for more than k segments; a dot is a midpoint when
 * that holds for the same k on both sides of it. A dot between two cells has the segment it
 * sits on drawn and is measured from those cells. One in a cell is measured both across and
 * down: the sides the line doesn't take are equally long too, at nothing.
 *
 * Being one loop is left out. When the dots are on several loops, each of those gets "the line
 * leaves this loop's cells", and the board is solved again. Loops without a dot don't matter:
 * dropping them leaves an answer.
 */
export function classifyMiddleLoop(
  { width, height, dots }: MiddleLoopCanon,
  budget?: SearchBudget,
  options?: SatOptions,
): { verdict: Verdict; solution: LoopSolution | null } {
  const board = segmentsOf(height, width);
  const { segments, rays } = board;
  // The cell a dot is in, or the upper or left one of the two it is between.
  const cellOf = dots.map(({ dr, dc }) => Math.floor((dr - 1) / 2) * width + Math.floor((dc - 1) / 2));

  return classifySat((cnf) => {
    const line = segments.map(cnf.fresh);
    /** A clause of literals and constants: true drops it, false drops the literal. */
    const clause = (...parts: (number | boolean)[]) => {
      if (!parts.includes(true)) cnf.clause(...parts.filter((q): q is number => typeof q === "number"));
    };
    const longer = armLengths(rays, line, clause, cnf.fresh);
    const not = (q: number | boolean) => (typeof q === "boolean" ? !q : q ^ 1);

    for (const byDir of rays) noneOrTwo(cnf.clause, byDir.flatMap((ray) => (ray.length > 0 ? [line[ray[0]]] : [])));
    cnf.clause(...line);

    /** The line runs as far from cell x in direction d as from cell y in direction e. */
    const even = (x: number, d: number, y: number, e: number) => {
      cnf.checkTime();
      for (let k = 0; k < Math.max(rays[x][d].length, rays[y][e].length); k++) {
        clause(not(longer(x, d, k)), longer(y, e, k));
        clause(longer(x, d, k), not(longer(y, e, k)));
      }
    };
    dots.forEach(({ dr, dc }, i) => {
      const x = cellOf[i];
      if (dc % 2 === 0) {
        clause(longer(x, RIGHT, 0));
        even(x, LEFT, x + 1, RIGHT);
      } else if (dr % 2 === 0) {
        clause(longer(x, DOWN, 0));
        even(x, UP, x + width, DOWN);
      } else {
        clause(longer(x, RIGHT, 0), longer(x, DOWN, 0));
        even(x, LEFT, x, RIGHT);
        even(x, UP, x, DOWN);
      }
    });

    return () => {
      const loops = loopsOf(board, (s) => cnf.on(line[s])).map((loop) => {
        const cells = new Set(loop.cells);
        return { ...loop, cells, dots: cellOf.filter((x) => cells.has(x)).length };
      });
      const whole = loops.find((loop) => loop.dots === dots.length);
      if (whole) {
        const drawn = new Set(whole.segments);
        // No loop contains another, so this much is no other answer's.
        return { solution: toEdges(board, (s) => drawn.has(s)), key: whole.segments.map((s) => line[s]) };
      }
      for (const { cells, dots: held } of loops) {
        if (held > 0) cnf.clause(...line.filter((_, s) => cells.has(segments[s][0]) !== cells.has(segments[s][1])));
      }
      return null;
    };
  }, budget, options);
}
