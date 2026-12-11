import { PuzzleDefinition } from "../types/puzzle";
import { StaringArrows2Canon } from "../types/canon";
import { fromValues, staringArrows2Progress } from "../components/staringArrows2Rules";
import { ProgressCalculator } from "./index";

export const computeStaringArrows2Progress: ProgressCalculator = {
  puzzleType: 60,

  // White cells covered by valid facing pairs (their arrows and the cells between).
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as StaringArrows2Canon;
    return staringArrows2Progress(canonRepr, fromValues(canonRepr, userValues));
  },
};
