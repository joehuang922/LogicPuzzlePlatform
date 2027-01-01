import { PuzzleDefinition } from "../types/puzzle";
import { DotchiLoopCanon } from "../types/canon";
import { dotchiLoopProgress, fromValues } from "../components/dotchiLoopRules";
import { ProgressCalculator } from "./index";

export const computeDotchiLoopProgress: ProgressCalculator = {
  puzzleType: 77,

  // White circles the loop passes through, over all of them.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as DotchiLoopCanon;
    const { loop } = fromValues(canonRepr.cells.length, canonRepr.cells[0].length, userValues);
    return dotchiLoopProgress(canonRepr, loop);
  },
};
