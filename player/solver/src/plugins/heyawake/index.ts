import { SolverPlugin } from "../../types";
import { HeyawakeModel, HeyawakeCanon } from "./model";
import { classifyHeyawake } from "./sat";

/**
 * Heyawake (type 21). The solution is the shaded grid (1 shaded, 0 not), stored in the
 * HeyawakeAnswer shape { states }.
 */
export const heyawakePlugin: SolverPlugin<HeyawakeCanon> = {
  puzzleType: 21,
  buildModel: (canon) => HeyawakeModel.fromCanon(canon),
  // The gate runs a SAT encoding: the model's search never settled a 64x50.
  classify: (canon, budget) => classifyHeyawake(canon, budget),
  serializeSolution: (states) => ({ states }),
};

export type { HeyawakeCanon };
export { HeyawakeModel };
