import { SatPlugin } from "../../types";
import { NikuzukeCanon, NikuzukeSolution, classifyNikuzuke } from "./sat";

/** Nikuzuke (type 54). solution_repr is { grids: { h, v } }, the borders between blocks. */
export const nikuzukePlugin: SatPlugin<NikuzukeCanon, NikuzukeSolution> = {
  puzzleType: 54,
  classify: classifyNikuzuke,
};
