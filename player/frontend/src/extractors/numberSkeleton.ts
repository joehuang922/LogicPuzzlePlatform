import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { NumberSkeletonCanon } from "../types/canon";
import { findSlots, placementsFromValues, placementsToAnswer } from "../components/numberSkeletonRules";

export const numberSkeletonExtractor: AnswerExtractor = {
  puzzleType: 69,

  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as NumberSkeletonCanon;
    const slots = findSlots(canonRepr.cells);
    const placed = placementsFromValues(userValues, slots.length, canonRepr.numbers.length);
    return { placements: placementsToAnswer(slots, placed) };
  },
};
