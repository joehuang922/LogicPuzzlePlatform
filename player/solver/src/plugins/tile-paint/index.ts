import { SolverPlugin } from "../../types";
import { TilePaintModel, TilePaintCanon, TilePaintSolution } from "./model";

/**
 * Tile Paint (type 40), gate only. solution_repr is `{ states }` (rows x cols, 1 shaded,
 * 0 otherwise), the answer's shape without marks, which drives the on-track check.
 */
export const tilePaintPlugin: SolverPlugin<TilePaintCanon, unknown, TilePaintSolution> = {
  puzzleType: 40,
  buildModel: (canon) => TilePaintModel.fromCanon(canon),
  serializeSolution: (solution) => solution,
};

export type { TilePaintCanon, TilePaintSolution };
export { TilePaintModel };
