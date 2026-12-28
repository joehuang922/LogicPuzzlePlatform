import { SearchBudget } from "../../drivers";
import { asFound, classifySat, oneLoop } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { armLengths, longerArm } from "../l-ring/sat";
import { LRingCanon, readBoard } from "../l-ring/model";
import { LoopSolution, noneOrTwo, toEdges } from "../loop/segments";

/**
 * L-Ring's encoding with every segment on one of two loops, and each of them two or none at
 * every cell. Where both pass through a cell, each goes straight on. An arm runs on while
 * the next segment is drawn, over crossings too. That each is one loop is enforced lazily.
 */
export function classifyDoubleLRing(canon: LRingCanon, budget?: SearchBudget, options?: SatOptions) {
  const board = readBoard(canon);
  const { segments, rays, arrow } = board;
  return classifySat<LoopSolution>((cnf) => {
    /** Add a clause of literals and constants: true drops it, false drops the literal. */
    const clause = (...parts: (number | boolean)[]) => {
      if (!parts.includes(true)) cnf.clause(...parts.filter((q): q is number => typeof q === "number"));
    };
    const loops = [0, 1].map(() => segments.map(cnf.fresh));
    const line = segments.map((_, s) => {
      cnf.clause(loops[0][s] ^ 1, loops[1][s] ^ 1);
      return cnf.any([loops[0][s], loops[1][s]]);
    });
    const at = rays.map((byDir) => byDir.map((ray): number | undefined => ray[0]));
    const used = loops.map((loop) => {
      cnf.clause(...loop);
      return at.map((ways) => {
        const touching = ways.flatMap((s) => (s === undefined ? [] : [loop[s]]));
        noneOrTwo(cnf.clause, touching);
        return cnf.any(touching);
      });
    });
    at.forEach((ways, x) =>
      ways.forEach((s, d) => {
        if (s === undefined) return;
        const ahead = ways[(d + 2) % 4];
        const across = [used[0][x] ^ 1, used[1][x] ^ 1];
        for (const loop of loops) cnf.clause(loop[s] ^ 1, ...across, ...(ahead === undefined ? [] : [loop[ahead]]));
      }),
    );
    const longer = armLengths(rays, line, clause, cnf.fresh);
    arrow.forEach((a, x) => {
      if (a < 0) return;
      cnf.clause(used[0][x] ^ 1, used[1][x] ^ 1);
      longerArm(rays[x], x, a, longer, clause);
    });
    // The loops have no names: call the one through the first arrow the first.
    const first = arrow.findIndex((a) => a >= 0);
    if (first >= 0) cnf.clause(used[0][first]);

    return () => {
      const whole = loops.map((loop, i) => oneLoop(cnf, segments, loop, used[i]));
      if (whole.includes(false)) return null;
      return { solution: toEdges(board, (s) => cnf.on(line[s])), key: asFound(cnf, line) };
    };
  }, budget, options);
}
