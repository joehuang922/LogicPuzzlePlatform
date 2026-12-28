import { SatPlugin } from "../../types";
import { HashiCanon, HashiSolution, classifyHashi } from "./sat";

/** Hashi (type 34). solution_repr is { bridges: { h, v } }, 0 to 2 per segment. */
export const hashiPlugin: SatPlugin<HashiCanon, HashiSolution> = {
  puzzleType: 34,
  classify: classifyHashi,
};
