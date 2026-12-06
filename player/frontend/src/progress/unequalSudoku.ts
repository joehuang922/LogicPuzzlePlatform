import { PuzzleDefinition } from "../types/puzzle";
import { UnequalSudokuCanon } from "../types/canon";
import { ProgressCalculator } from "./index";

export const computeUnequalSudokuProgress: ProgressCalculator = {
  puzzleType: 29,

  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as UnequalSudokuCanon;

    let totalEmpty = 0;
    let filled = 0;

    const n = canonRepr.hints.length;
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        const hint = canonRepr.hints[row]?.[col] ?? 0;
        if (hint === 0) {
          totalEmpty++;
          const val = userValues[`${col},${row}`] ?? 0;
          if (val > 0) filled++;
        }
      }
    }

    if (totalEmpty === 0) return 100;
    return (filled / totalEmpty) * 100;
  },
};
