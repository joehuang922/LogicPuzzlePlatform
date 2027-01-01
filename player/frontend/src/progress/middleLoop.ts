import { PuzzleDefinition } from "../types/puzzle";
import { MiddleLoopCanon } from "../types/canon";
import { middleLoopProgress, fromValues } from "../components/middleLoopRules";
import { ProgressCalculator } from "./index";

export const computeMiddleLoopProgress: ProgressCalculator = {
  puzzleType: 76,

  // Dots that are the middle of a finished straight part, over all dots.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as MiddleLoopCanon;
    const { loop } = fromValues(canonRepr.height, canonRepr.width, userValues);
    return middleLoopProgress(canonRepr, loop);
  },
};
