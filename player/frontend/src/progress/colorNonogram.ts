import { PuzzleDefinition } from "../types/puzzle";
import { ProgressCalculator } from "./index";
import { colorNonogramProgress, parseColorNonogramCanon } from "../components/colorNonogramRules";

/** Share of cells painted or crossed, as Nonogram counts it. */
export const computeColorNonogramProgress: ProgressCalculator = {
  puzzleType: 71,

  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    return colorNonogramProgress(parseColorNonogramCanon(puzzle.canonRepr), userValues);
  },
};
