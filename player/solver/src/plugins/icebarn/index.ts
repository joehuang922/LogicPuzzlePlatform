import { SatPlugin } from "../../types";
import { LoopSolution } from "../loop/segments";
import { IcebarnCanon, classifyIcebarn } from "./sat";

/** Icebarn (type 79). solution_repr is { edges: { h, v } }, without the player's marks. */
export const icebarnPlugin: SatPlugin<IcebarnCanon, LoopSolution> = {
  puzzleType: 79,
  classify: classifyIcebarn,
};
