import { SolverPlugin } from "../../types";
import { PencilsModel, PencilsCanon, PencilsSolution } from "./model";
import { classifyPencils } from "./sat";

/**
 * Pencils (type 8). solution() already returns the PencilsAnswer shape
 * { trails, heads, edges }: trail segments, the heads the player places (given heads stay
 * in the canon), and walls around every body. The gate runs a SAT encoding (`sat.ts`): the
 * native model's backtracking doesn't finish every 45x31.
 */
export const pencilsPlugin: SolverPlugin<PencilsCanon, unknown, PencilsSolution> = {
  puzzleType: 8,
  buildModel: (canon) => PencilsModel.fromCanon(canon),
  classify: (canon, budget) => classifyPencils(canon, budget),
  serializeSolution: (solution) => solution,
};

export type { PencilsCanon, PencilsSolution };
export { PencilsModel };
