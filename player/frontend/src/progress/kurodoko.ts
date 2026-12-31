import { PuzzleDefinition } from "../types/puzzle";
import { KurodokoCanon } from "../types/canon";
import { kurodokoProgress, fromValues } from "../components/kurodokoRules";
import { ProgressCalculator } from "./index";

export const computeKurodokoProgress: ProgressCalculator = {
  puzzleType: 73,

  // Cells without a number shaded or dotted, over all of them.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as KurodokoCanon;
    return kurodokoProgress(canonRepr, fromValues(canonRepr, userValues));
  },
};
