import { SatPlugin } from "../../types";
import { ThreeWayRoadCanon, classifyThreeWayRoad } from "./sat";

/** Three-way Road (type 56). solution_repr is { states }, without the player's dots. */
export const threeWayRoadPlugin: SatPlugin<ThreeWayRoadCanon, { states: number[][] }> = {
  puzzleType: 56,
  classify: classifyThreeWayRoad,
};
