import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { StaringArrows2Canon } from "../types/canon";
import { toAnswer } from "../components/staringArrows2Rules";

export const staringArrows2Extractor: AnswerExtractor = {
  puzzleType: 60,

  // { arrows }: rows x cols, 1-4 = up / right / down / left, 5 = dot, 0 = empty.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as StaringArrows2Canon;
    return toAnswer(canonRepr, userValues);
  },
};
