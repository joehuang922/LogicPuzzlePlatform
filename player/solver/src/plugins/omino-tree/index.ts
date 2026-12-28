import { SolverPlugin } from "../../types";
import { OminoTreeCanon, OminoTreeModel, OminoTreeSolution } from "./model";
import { classifyOminoTree } from "./sat";

/**
 * Omino Tree (type 38), gate only: a SAT encoding (`sat.ts`). solution_repr is the answer
 * shape { grids: { h, v } }.
 */
export const ominoTreePlugin: SolverPlugin<OminoTreeCanon, unknown, OminoTreeSolution> = {
  puzzleType: 38,
  buildModel: (canon) => OminoTreeModel.fromCanon(canon),
  classify: (canon, budget) => classifyOminoTree(canon, budget),
  serializeSolution: (solution) => solution,
};

export type { OminoTreeCanon, OminoTreeSolution };
export { OminoTreeModel, classifyOminoTree };
