import { SolverPlugin } from "../../types";
import { HalfFullPaintCanon, HalfFullPaintModel, HalfFullPaintSolution } from "./model";
import { classifyHalfFullPaint } from "./sat";

/**
 * Half-Full Paint (type 48), gate only: a SAT encoding (`sat.ts`). solution_repr is the
 * answer shape { states }, without the player's dots.
 */
export const halfFullPaintPlugin: SolverPlugin<HalfFullPaintCanon, unknown, HalfFullPaintSolution> = {
  puzzleType: 48,
  buildModel: (canon) => HalfFullPaintModel.fromCanon(canon),
  classify: (canon, budget) => classifyHalfFullPaint(canon, budget),
  serializeSolution: (solution) => solution,
};

export type { HalfFullPaintCanon, HalfFullPaintSolution };
export { HalfFullPaintModel, classifyHalfFullPaint };
