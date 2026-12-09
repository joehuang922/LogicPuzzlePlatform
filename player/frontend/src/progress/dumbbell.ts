import { PuzzleDefinition } from "../types/puzzle";
import { DumbbellCanon } from "../types/canon";
import { dumbbellProgress, fromValues } from "../components/dumbbellRules";
import { ProgressCalculator } from "./index";

export const computeDumbbellProgress: ProgressCalculator = {
  puzzleType: 57,

  // Rooms holding exactly two circles, over all rooms.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as DumbbellCanon;
    const { dumbbells } = fromValues(canonRepr.cells.length, canonRepr.cells[0].length, userValues);
    return dumbbellProgress(canonRepr, dumbbells);
  },
};
