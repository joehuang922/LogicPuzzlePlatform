import { SolverPlugin } from "../../types";
import { KuralinModel, KuralinCanon, KuralinSolution } from "./model";

/**
 * Kuralin (type 28). solution() already returns the KuralinAnswer shape
 * { blacks, edges: { h, v } } (Yajilin's), which is stored as solution_repr as is.
 */
export const kuralinPlugin: SolverPlugin<KuralinCanon, unknown, KuralinSolution> = {
  puzzleType: 28,
  buildModel: (canon) => KuralinModel.fromCanon(canon),
  serializeSolution: (solution) => solution,
};

export type { KuralinCanon, KuralinSolution };
export { KuralinModel };
