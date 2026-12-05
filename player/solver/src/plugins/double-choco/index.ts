import { SolverPlugin } from "../../types";
import { DoubleChocoModel, DoubleChocoCanon, DoubleChocoSolution } from "./model";
import { classifyDoubleChoco } from "./search";

/**
 * Double Choco (type 4). The solution is the room borders, stored in the answer shape
 * { grids: { h, v } }.
 */
export const doubleChocoPlugin: SolverPlugin<DoubleChocoCanon, unknown, DoubleChocoSolution> = {
  puzzleType: 4,
  buildModel: (canon) => DoubleChocoModel.fromCanon(canon),
  // Per-area search with the deadline also checked inside room enumerations (search.ts).
  classify: (canon, budget) => classifyDoubleChoco(canon, budget),
  serializeSolution: (solution) => solution,
};

export type { DoubleChocoCanon, DoubleChocoSolution };
export { DoubleChocoModel, classifyDoubleChoco };
