import { SatPlugin } from "../../types";
import { LoopSolution } from "../loop/segments";
import { MiddleLoopCanon, classifyMiddleLoop } from "./sat";

/** Middle Loop (type 76). solution_repr is { edges: { h, v } }, without the player's marks. */
export const middleLoopPlugin: SatPlugin<MiddleLoopCanon, LoopSolution> = {
  puzzleType: 76,
  classify: classifyMiddleLoop,
};
