import { PuzzleDefinition } from "../types/puzzle";
import { DotPlateCanon } from "../types/canon";
import { dotPlateProgress, fromValues } from "../components/dotPlateRules";
import { ProgressCalculator } from "./index";

export const computeDotPlateProgress: ProgressCalculator = {
  puzzleType: 59,

  // Cells in valid blocks (not a rectangle, no 2x2, no line inside), over all cells.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as DotPlateCanon;
    return dotPlateProgress(canonRepr, fromValues(canonRepr, userValues));
  },
};
