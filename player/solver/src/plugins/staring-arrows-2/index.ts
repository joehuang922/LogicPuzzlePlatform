import { SatPlugin } from "../../types";
import { StaringArrows2Canon, classifyStaringArrows2 } from "./sat";

/** Staring Arrows 2 (type 60). solution_repr is { arrows }, 1-4 up / right / down / left, without the player's dots. */
export const staringArrows2Plugin: SatPlugin<StaringArrows2Canon, { arrows: number[][] }> = {
  puzzleType: 60,
  classify: classifyStaringArrows2,
};
