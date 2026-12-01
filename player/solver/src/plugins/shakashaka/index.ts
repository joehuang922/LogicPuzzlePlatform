import { SolverPlugin } from "../../types";
import { ShakashakaModel, ShakashakaCanon, ShakashakaSolution } from "./model";

/**
 * Shakashaka (type 11), gate only. solution_repr is `{ states }`: per white cell 0 (no
 * triangle) or the triangle 1-4, as the answer's states without dot marks.
 */
export const shakashakaPlugin: SolverPlugin<ShakashakaCanon, unknown, ShakashakaSolution> = {
  puzzleType: 11,
  buildModel: (canon) => ShakashakaModel.fromCanon(canon),
  serializeSolution: (solution) => solution,
};

export type { ShakashakaCanon, ShakashakaSolution };
export { ShakashakaModel };
