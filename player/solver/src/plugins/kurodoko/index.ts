import { SatPlugin } from "../../types";
import { KurodokoCanon, classifyKurodoko } from "./sat";

/** Kurodoko (type 73). solution_repr is { states }, 1 shaded, without the player's dots. */
export const kurodokoPlugin: SatPlugin<KurodokoCanon, { states: number[][] }> = {
  puzzleType: 73,
  classify: classifyKurodoko,
};
