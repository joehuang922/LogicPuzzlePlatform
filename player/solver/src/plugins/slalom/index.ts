import { SatPlugin } from "../../types";
import { SlalomCanon, SlalomTrail, classifySlalom } from "./sat";

/** Slalom (type 10). solution_repr mirrors the SlalomAnswer shape, { trail: { h, v } }. */
export const slalomPlugin: SatPlugin<SlalomCanon, { trail: SlalomTrail }> = {
  puzzleType: 10,
  classify: classifySlalom,
};
