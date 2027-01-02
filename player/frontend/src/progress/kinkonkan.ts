import { PuzzleDefinition } from "../types/puzzle";
import { KinkonkanCanon } from "../types/canon";
import { dims, fromValues, kinkonkanProgress } from "../components/kinkonkanRules";
import { ProgressCalculator } from "./index";

export const computeKinkonkanProgress: ProgressCalculator = {
  puzzleType: 78,

  // Rooms with exactly one mirror, over all of them.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as KinkonkanCanon;
    const { rows, cols } = dims(canonRepr);
    return kinkonkanProgress(canonRepr, fromValues(rows, cols, userValues));
  },
};
