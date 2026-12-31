import { SatPlugin } from "../../types";
import { SukoroCanon, classifySukoro } from "./sat";

/** Sukoro (type 74). solution_repr is { numbers }, givens filled in, without the player's marks. */
export const sukoroPlugin: SatPlugin<SukoroCanon, { numbers: number[][] }> = {
  puzzleType: 74,
  classify: classifySukoro,
};
