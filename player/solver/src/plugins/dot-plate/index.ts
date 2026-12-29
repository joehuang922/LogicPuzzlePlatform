import { SatPlugin } from "../../types";
import { DotPlateCanon, classifyDotPlate } from "./sat";

/** Dot Plate (type 59). solution_repr is { grids: { h, v } }, given lines included, without the player's crosses. */
export const dotPlatePlugin: SatPlugin<DotPlateCanon, { grids: { h: number[][]; v: number[][] } }> = {
  puzzleType: 59,
  classify: classifyDotPlate,
};
