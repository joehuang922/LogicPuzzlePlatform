import { SearchBudgetExceeded, classifyAndSolve } from "../../drivers";
import { SolverPlugin } from "../../types";
import { HellGolfModel, HellGolfCanon, HellGolfSolution } from "./model";

/**
 * Hell Golf (type 19). solution() already returns the HellGolfAnswer shape
 * { trails: [{ path }] }, aligned with the balls. `classify` only passes the budget on to
 * the listing of trails, which happens before any search and grows with the ball numbers.
 */
export const hellGolfPlugin: SolverPlugin<HellGolfCanon, unknown, HellGolfSolution> = {
  puzzleType: 19,
  buildModel: (canon) => HellGolfModel.fromCanon(canon),
  classify: (canon, budget) => {
    try {
      return classifyAndSolve(HellGolfModel.fromCanon(canon, budget), budget);
    } catch (err) {
      if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
      throw err;
    }
  },
  serializeSolution: (solution) => solution,
};

export type { HellGolfCanon, HellGolfSolution };
export { HellGolfModel };
