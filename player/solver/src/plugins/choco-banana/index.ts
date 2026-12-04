import { SolverPlugin } from "../../types";
import { ChocoBananaModel, ChocoBananaCanon } from "./model";

/**
 * Choco Banana (type 16). The solution is the shaded grid (1 shaded, 0 not), stored in
 * the ChocoBananaAnswer shape { states }.
 */
export const chocoBananaPlugin: SolverPlugin<ChocoBananaCanon> = {
  puzzleType: 16,
  buildModel: (canon) => ChocoBananaModel.fromCanon(canon),
  serializeSolution: (states) => ({ states }),
};

export type { ChocoBananaCanon };
export { ChocoBananaModel };
