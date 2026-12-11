import { PuzzleDefinition } from "../types/puzzle";
import { FakeArrowCanon } from "../types/canon";
import { fakeArrowProgress, fromValues } from "../components/fakeArrowRules";
import { ProgressCalculator } from "./index";

export const computeFakeArrowProgress: ProgressCalculator = {
  puzzleType: 61,

  // Cells touched by a loop segment, painted or carrying a mark (× or •), over all cells.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as FakeArrowCanon;
    const { loop, marks } = fromValues(canonRepr.cells.length, canonRepr.cells[0].length, userValues);
    return fakeArrowProgress(canonRepr, loop, marks);
  },
};
