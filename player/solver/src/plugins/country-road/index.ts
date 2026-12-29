import { SolverPlugin } from "../../types";
import { LoopSolution } from "../loop/segments";
import { CountryRoadCanon, countryRoadModel } from "./model";
import { classifyCountryRoad } from "./sat";

/**
 * Country Road (type 41), gate only: a SAT encoding (`sat.ts`). solution_repr is the
 * answer's { edges: { h, v } }, without the player's `marks`.
 */
export const countryRoadPlugin: SolverPlugin<CountryRoadCanon, unknown, LoopSolution> = {
  puzzleType: 41,
  buildModel: (canon) => countryRoadModel(canon),
  classify: (canon, budget) => classifyCountryRoad(canon, budget),
  serializeSolution: (solution) => solution,
};

export type { CountryRoadCanon };
export { countryRoadModel, classifyCountryRoad };
