import { SatPlugin } from "../../types";
import { LoopSolution } from "../loop/segments";
import { DotchiLoopCanon, classifyDotchiLoop } from "./sat";

/** Dotchi Loop (type 77). solution_repr is { edges: { h, v } }, without the player's marks. */
export const dotchiLoopPlugin: SatPlugin<DotchiLoopCanon, LoopSolution> = {
  puzzleType: 77,
  classify: classifyDotchiLoop,
};
