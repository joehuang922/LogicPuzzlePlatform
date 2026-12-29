import { SolverPlugin } from "../../types";
import { BalanceLinkCanon, BalanceLinkModel, BalanceLinkSolution } from "./model";
import { classifyBalanceLink } from "./sat";

/**
 * Balance Link (type 32), gate only: a SAT encoding (`sat.ts`). solution_repr is the answer
 * shape { edges: { h, v } }.
 */
export const balanceLinkPlugin: SolverPlugin<BalanceLinkCanon, unknown, BalanceLinkSolution> = {
  puzzleType: 32,
  buildModel: (canon) => BalanceLinkModel.fromCanon(canon),
  classify: (canon, budget) => classifyBalanceLink(canon, budget),
  serializeSolution: (solution) => solution,
};

export type { BalanceLinkCanon, BalanceLinkSolution };
export { BalanceLinkModel, classifyBalanceLink };
