import { SatPlugin } from "../../types";
import { OreDangoCanon, classifyOreDango } from "./sat";

/** Ore Dango (type 58). solution_repr is { states }, without the player's dots. */
export const oreDangoPlugin: SatPlugin<OreDangoCanon, { states: number[][] }> = {
  puzzleType: 58,
  classify: classifyOreDango,
};
