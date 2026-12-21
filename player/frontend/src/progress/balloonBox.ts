import { PuzzleDefinition } from "../types/puzzle";
import { BalloonBoxCanon } from "../types/canon";
import { ProgressCalculator } from "./index";
import { balloonBoxProgress, fromValues } from "../components/balloonBoxRules";

export const computeBalloonBoxProgress: ProgressCalculator = {
  puzzleType: 70,

  // Cells in finished sets / all cells: white cells a string touches, plus the cells of
  // each rectangular balloon exactly one string runs into.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as BalloonBoxCanon;
    return balloonBoxProgress(canonRepr, fromValues(canonRepr, userValues));
  },
};
