import { SolverPlugin } from "../../types";
import { PictoLinkModel, PictoLinkCanon, PictoLinkSolution } from "./model";

/**
 * Picto Link (type 27), gate only. solution() already returns the answer shape
 * { edges: { h, v }, singles }, which drives the on-track check.
 */
export const pictoLinkPlugin: SolverPlugin<PictoLinkCanon, unknown, PictoLinkSolution> = {
  puzzleType: 27,
  buildModel: (canon) => PictoLinkModel.fromCanon(canon),
  serializeSolution: (solution) => solution,
};

export type { PictoLinkCanon, PictoLinkSolution };
export { PictoLinkModel };
