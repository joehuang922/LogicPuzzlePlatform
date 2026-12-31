import { PuzzleDefinition } from "../types/puzzle";
import { YajisanKazusanCanon } from "../types/canon";
import { yajisanKazusanProgress, fromValues } from "../components/yajisanKazusanRules";
import { ProgressCalculator } from "./index";

export const computeYajisanKazusanProgress: ProgressCalculator = {
  puzzleType: 75,

  // Cells shaded or dotted, over all cells.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as YajisanKazusanCanon;
    return yajisanKazusanProgress(fromValues(canonRepr, userValues));
  },
};
