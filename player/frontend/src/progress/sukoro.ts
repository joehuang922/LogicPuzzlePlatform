import { PuzzleDefinition } from "../types/puzzle";
import { SukoroCanon } from "../types/canon";
import { sukoroProgress } from "../components/sukoroRules";
import { ProgressCalculator } from "./index";

export const computeSukoroProgress: ProgressCalculator = {
  puzzleType: 74,

  // Cells without a given that hold a number or a cross, over all of them.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as SukoroCanon;
    return sukoroProgress(canonRepr, userValues);
  },
};
