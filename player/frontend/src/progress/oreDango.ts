import { PuzzleDefinition } from "../types/puzzle";
import { OreDangoCanon } from "../types/canon";
import { oreDangoProgress } from "../components/oreDangoRules";
import { ProgressCalculator } from "./index";

export const computeOreDangoProgress: ProgressCalculator = {
  puzzleType: 58,

  // Circles the player has decided (black or dot) over all circles.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as OreDangoCanon;
    return oreDangoProgress(canonRepr, userValues);
  },
};
