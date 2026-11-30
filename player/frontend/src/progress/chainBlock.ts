import { PuzzleDefinition } from "../types/puzzle";
import { ChainBlockCanon } from "../types/canon";
import { chainBlockProgress, fromValues } from "../components/chainBlockRules";
import { ProgressCalculator } from "./index";

export const computeChainBlockProgress: ProgressCalculator = {
  puzzleType: 51,

  // Non-clue cells shaded or dotted, over all non-clue cells.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as ChainBlockCanon;
    return chainBlockProgress(canonRepr, fromValues(canonRepr, userValues));
  },
};
