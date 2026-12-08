import { PuzzleDefinition } from "../types/puzzle";
import { NikuzukeCanon } from "../types/canon";
import { fromValues, nikuzukeProgress } from "../components/nikuzukeRules";
import { ProgressCalculator } from "./index";

export const computeNikuzukeProgress: ProgressCalculator = {
  puzzleType: 54,

  // Cells in valid blocks (one clue = size, no crossing, no border inside) over all cells.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as NikuzukeCanon;
    return nikuzukeProgress(canonRepr, fromValues(canonRepr, userValues));
  },
};
