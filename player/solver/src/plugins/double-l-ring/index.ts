import { SatPlugin } from "../../types";
import { LRingCanon } from "../l-ring/model";
import { LoopSolution } from "../loop/segments";
import { classifyDoubleLRing } from "./sat";

/** Double L-Ring (type 68). solution_repr is { edges: { h, v } }; a crossing has all four segments. */
export const doubleLRingPlugin: SatPlugin<LRingCanon, LoopSolution> = {
  puzzleType: 68,
  classify: classifyDoubleLRing,
};
