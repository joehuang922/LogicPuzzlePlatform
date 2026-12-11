import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { DotPlateCanon } from "../types/canon";
import { toAnswer } from "../components/dotPlateRules";

export const dotPlateExtractor: AnswerExtractor = {
  puzzleType: 59,

  // { grids: { h, v } }: every interior edge, 1 = line (given lines included), 2 = cross.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as DotPlateCanon;
    return toAnswer(canonRepr, userValues);
  },
};
