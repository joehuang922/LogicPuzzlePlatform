import { SearchBudgetExceeded, classifyAndSolve } from "../../drivers";
import { SolverPlugin } from "../../types";
import { TentaishowModel, TentaishowCanon, TentaishowSolution } from "./model";

/**
 * Tentai Show (type 20). solution() already returns the TentaishowAnswer shape
 * { edges: { h, v } }, the walls between regions. `classify` only passes the budget on to
 * the model, whose probing at construction is most of the work on a big board.
 */
export const tentaishowPlugin: SolverPlugin<TentaishowCanon, unknown, TentaishowSolution> = {
  puzzleType: 20,
  buildModel: (canon) => TentaishowModel.fromCanon(canon),
  classify: (canon, budget) => {
    try {
      return classifyAndSolve(TentaishowModel.fromCanon(canon, budget), budget);
    } catch (err) {
      if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
      throw err;
    }
  },
  serializeSolution: (solution) => solution,
};

export type { TentaishowCanon, TentaishowSolution };
export { TentaishowModel };
