import { SatPlugin } from "../../types";
import { YajisanKazusanCanon, classifyYajisanKazusan } from "./sat";

/** Yajisan-Kazusan (type 75). solution_repr is { states }, 1 shaded, without the player's dots. */
export const yajisanKazusanPlugin: SatPlugin<YajisanKazusanCanon, { states: number[][] }> = {
  puzzleType: 75,
  classify: classifyYajisanKazusan,
};
