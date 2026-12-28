import { SolverPlugin } from "../../types";
import { LRingCanon, LRingModel, LRingSolution } from "./model";
import { classifyLRing } from "./sat";

/** Gate only: a SAT encoding (`sat.ts`). solution_repr is the answer shape { edges: { h, v } }. */
const plugin = (puzzleType: number, perfect: boolean): SolverPlugin<LRingCanon, unknown, LRingSolution> => ({
  puzzleType,
  buildModel: (canon) => LRingModel.fromCanon(canon, perfect),
  classify: (canon, budget) => classifyLRing(canon, perfect, budget),
  serializeSolution: (solution) => solution,
});

/** L-Ring (type 33). */
export const lRingPlugin = plugin(33, false);
/** Perfect L-Ring (type 42): L-Ring with a rule for the turns without an arrow. */
export const perfectLRingPlugin = plugin(42, true);

export type { LRingCanon, LRingSolution };
export { LRingModel, classifyLRing };
