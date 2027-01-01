import { Cnf, Found } from "../../sat/classify";
import { LoopSolution, Segments, loopsOf, toEdges } from "./segments";

/**
 * Reads a model of "one loop, through all of these cells" that was stated without the "one":
 * every cell has none or two of the segments `line`. The answer is the loop that has all of
 * the cells; others beside it have none of them, and dropping those leaves an answer. When the
 * cells are on several loops, each of those gets "the line leaves this loop's cells", and the
 * board is to be solved again (null).
 */
export function loopThrough(cnf: Cnf, board: Segments, line: number[], through: number[]): Found<LoopSolution> | null {
  const loops = loopsOf(board, (s) => cnf.on(line[s])).map((loop) => {
    const cells = new Set(loop.cells);
    return { cells, segments: loop.segments, held: through.filter((x) => cells.has(x)).length };
  });
  const whole = loops.find(({ held }) => held === through.length);
  if (whole) {
    const drawn = new Set(whole.segments);
    // No loop contains another, so this much is no other answer's.
    return { solution: toEdges(board, (s) => drawn.has(s)), key: whole.segments.map((s) => line[s]) };
  }
  for (const { cells, held } of loops) {
    if (held === 0) continue;
    cnf.clause(...line.filter((_, s) => cells.has(board.segments[s][0]) !== cells.has(board.segments[s][1])));
  }
  return null;
}
