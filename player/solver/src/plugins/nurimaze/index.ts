import { SolverPlugin } from "../../types";
import { NurimazeModel, NurimazeCanon } from "./model";
import { classifyNurimaze } from "./sat";

/**
 * Nurimaze (type 3). The solution is the answer's `states` grid (1 black, 2 white),
 * which `solution()` already returns.
 */
export const nurimazePlugin: SolverPlugin<NurimazeCanon> = {
  puzzleType: 3,
  buildModel: (canon) => NurimazeModel.fromCanon(canon),
  // The gate runs a SAT encoding: probing every room took ~20s on a 45x31.
  classify: (canon, budget) => classifyNurimaze(canon, budget),
  serializeSolution: (grid) => ({ states: grid }),
};

export type { NurimazeCanon };
export { NurimazeModel };
