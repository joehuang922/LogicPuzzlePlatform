import { SolverPlugin } from "../../types";
import { KakuroModel, KakuroCanon } from "../kakuro/model";

/**
 * Block Kakuro (type 62): the kakuro model, whose blocks join its runs (each is
 * "different digits adding up to the sum" over a rectangle). Answers are kakuro's.
 */
export const blockKakuroPlugin: SolverPlugin<KakuroCanon> = {
  puzzleType: 62,
  buildModel: (canon) => KakuroModel.fromCanon({ cells: canon.cells, blocks: canon.blocks ?? [] }),
  serializeSolution: (grid) => ({ values: grid }),
};
