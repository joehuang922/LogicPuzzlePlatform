import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { HeyamaruCanon } from "../types/canon";
import { fromValues } from "../components/heyamaruRules";

export const heyamaruExtractor: AnswerExtractor = {
  puzzleType: 55,

  // { states } from "col,row" values: 1 = ○, 2 = ◎, 3 = dot; unset cells are 0.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as HeyamaruCanon;
    return { states: fromValues(canonRepr, userValues) };
  },
};
