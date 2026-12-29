import { SolverPlugin } from "../../types";
import { FillominoModel, FillominoCanon, FillominoSolution } from "./model";
import { classifyFillomino } from "./sat";

/**
 * Fillomino (type 14). solution() already returns the FillominoAnswer shape
 * { numbers, edges }, the walls drawn wherever the numbers change.
 */
export const fillominoPlugin: SolverPlugin<FillominoCanon, unknown, FillominoSolution> = {
  puzzleType: 14,
  buildModel: (canon) => FillominoModel.fromCanon(canon),
  // The gate runs a SAT encoding: the model's probing never settled a 50x40.
  classify: (canon, budget) => classifyFillomino(canon, budget),
  serializeSolution: (solution) => solution,
};

export type { FillominoCanon, FillominoSolution };
export { FillominoModel };
