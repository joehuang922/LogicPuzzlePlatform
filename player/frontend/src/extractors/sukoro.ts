import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { SukoroCanon } from "../types/canon";
import { toAnswer } from "../components/sukoroRules";

export const sukoroExtractor: AnswerExtractor = {
  puzzleType: 74,

  // { numbers, marks }: rows x cols, from "col,row" values; numbers include the givens.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as SukoroCanon;
    return { ...toAnswer(canonRepr, userValues) };
  },
};
