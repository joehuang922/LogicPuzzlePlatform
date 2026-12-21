import { PuzzleDefinition } from "../types/puzzle";
import { NumberSkeletonCanon } from "../types/canon";
import { ProgressCalculator } from "./index";
import { countCells, filledCells, findSlots, placementsFromValues } from "../components/numberSkeletonRules";

export const computeNumberSkeletonProgress: ProgressCalculator = {
  puzzleType: 69,

  // White cells holding a digit / all white cells. Placements ride in userValues as
  // "p:<slot>" -> number index + 1.
  compute(puzzle: PuzzleDefinition, userValues: Record<string, number>): number {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as NumberSkeletonCanon;
    const total = countCells(canonRepr.cells);
    if (total === 0) return 0;
    const slots = findSlots(canonRepr.cells);
    const placed = placementsFromValues(userValues, slots.length, canonRepr.numbers.length);
    return Math.min(100, (filledCells(canonRepr, slots, placed) / total) * 100);
  },
};
