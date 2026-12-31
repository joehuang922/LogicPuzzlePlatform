import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { KurodokoCanon } from "../types/canon";
import { fromValues } from "../components/kurodokoRules";

export const kurodokoExtractor: AnswerExtractor = {
  puzzleType: 73,

  // { states }: rows x cols, 0 unset, 1 shaded, 2 dot, from "col,row" values; clue cells 0.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as KurodokoCanon;
    return { states: fromValues(canonRepr, userValues) };
  },
};
