import { PuzzleDefinition } from "../types/puzzle";
import { ThreeWayRoadCanon } from "../types/canon";
import { fromValues, threeWayRoadProgress } from "../components/threeWayRoadRules";
import { ProgressCalculator } from "./index";

export const computeThreeWayRoadProgress: ProgressCalculator = {
  puzzleType: 56,

  // Non-▽ cells shaded or dotted, over all non-▽ cells.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as ThreeWayRoadCanon;
    return threeWayRoadProgress(canonRepr, fromValues(canonRepr, userValues));
  },
};
