import { SatPlugin } from "../../types";
import { LoopSolution } from "../loop/segments";
import { MelonPieCanon, classifyMelonPie } from "./sat";

/** Melon Pie (type 49). solution_repr is { edges: { h, v } }, without the player's crosses. */
export const melonPiePlugin: SatPlugin<MelonPieCanon, LoopSolution> = {
  puzzleType: 49,
  classify: classifyMelonPie,
};
