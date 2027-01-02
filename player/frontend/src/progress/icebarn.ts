import { PuzzleDefinition } from "../types/puzzle";
import { IcebarnCanon } from "../types/canon";
import { icebarnProgress, fromValues } from "../components/icebarnRules";
import { ProgressCalculator } from "./index";

export const computeIcebarnProgress: ProgressCalculator = {
  puzzleType: 79,

  // Arrows with a segment through them and ice areas with one in them, over all of both.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as IcebarnCanon;
    const { loop } = fromValues(canonRepr.cells.length, canonRepr.cells[0].length, userValues);
    return icebarnProgress(canonRepr, loop);
  },
};
