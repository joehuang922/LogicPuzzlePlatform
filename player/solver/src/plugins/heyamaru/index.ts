import { SatPlugin } from "../../types";
import { HeyamaruCanon, classifyHeyamaru } from "./sat";

/** Heyamaru (type 55). solution_repr is { states }: 1 a circle, 2 a double one, without the player's dots. */
export const heyamaruPlugin: SatPlugin<HeyamaruCanon, { states: number[][] }> = {
  puzzleType: 55,
  classify: classifyHeyamaru,
};
