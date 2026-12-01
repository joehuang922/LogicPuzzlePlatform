import { SolverPlugin } from "../../types";
import { NumberLinkModel, NumberLinkCanon, NumberLinkSolution } from "./model";
import { classifyNumberLink } from "./sat";

/**
 * Number Link (type 17), gate only: the native model's root deductions, then a SAT
 * encoding (`sat.ts`). solution_repr is the answer shape { edges: { h, v } }.
 */
export const numberLinkPlugin: SolverPlugin<NumberLinkCanon, unknown, NumberLinkSolution> = {
  puzzleType: 17,
  buildModel: (canon) => NumberLinkModel.fromCanon(canon),
  classify: (canon, budget) => classifyNumberLink(canon, budget),
  serializeSolution: (solution) => solution,
};

export type { NumberLinkCanon, NumberLinkSolution };
export { NumberLinkModel, classifyNumberLink };
