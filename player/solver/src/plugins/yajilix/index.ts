import { SolverPlugin } from "../../types";
import { LoopSolution } from "../loop/segments";
import { YajilixCanon, yajilixModel } from "./model";
import { classifyYajilix } from "./sat";

/**
 * Gate only: a SAT encoding (`sat.ts`). solution_repr is the answer's { edges: { h, v } },
 * without the player's `marks`.
 */
const plugin = (puzzleType: number): SolverPlugin<YajilixCanon, unknown, LoopSolution> => ({
  puzzleType,
  buildModel: (canon) => yajilixModel(canon),
  classify: (canon, budget) => classifyYajilix(canon, budget),
  serializeSolution: (solution) => solution,
});

/** Yajilix (type 46). */
export const yajilixPlugin = plugin(46);
/** Majority Yajilix (type 47): clues without a number, whose kind must be the most common. */
export const majorityYajilixPlugin = plugin(47);

export type { YajilixCanon };
export { yajilixModel, classifyYajilix };
