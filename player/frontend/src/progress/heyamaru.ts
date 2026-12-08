import { PuzzleDefinition } from "../types/puzzle";
import { HeyamaruCanon } from "../types/canon";
import { heyamaruProgress } from "../components/heyamaruRules";
import { ProgressCalculator } from "./index";

export const computeHeyamaruProgress: ProgressCalculator = {
  puzzleType: 55,

  // Cells the player has decided (○, ◎ or dot) over all cells.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as HeyamaruCanon;
    return heyamaruProgress(canonRepr, userValues);
  },
};
