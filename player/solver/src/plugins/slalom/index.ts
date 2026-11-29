import { SolverPlugin } from "../../types";
import { SlalomModel, SlalomCanon, SlalomTrail } from "./model";

/**
 * Slalom (type 10). solution_repr mirrors the SlalomAnswer shape { trail: { h, v } };
 * solution() already returns the two edge grids, so this just wraps them.
 */
export const slalomPlugin: SolverPlugin<SlalomCanon, unknown, SlalomTrail> = {
  puzzleType: 10,
  buildModel: (canon) => SlalomModel.fromCanon(canon),
  serializeSolution: (trail) => ({ trail }),
};

export type { SlalomCanon, SlalomTrail };
export { SlalomModel };
