import { SatPlugin } from "../../types";
import { DumbbellCanon, classifyDumbbell } from "./sat";

/** Dumbbell (type 57). solution_repr is { dumbbells }, [r1, c1, r2, c2] each, without the player's marks. */
export const dumbbellPlugin: SatPlugin<DumbbellCanon, { dumbbells: number[][] }> = {
  puzzleType: 57,
  classify: classifyDumbbell,
};
