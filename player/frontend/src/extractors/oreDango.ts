import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { OreDangoCanon } from "../types/canon";
import { fromValues } from "../components/oreDangoRules";

export const oreDangoExtractor: AnswerExtractor = {
  puzzleType: 58,

  // { states } from "col,row" values: 1 = black, 2 = dot; unset circles and empty points are 0.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as OreDangoCanon;
    return { states: fromValues(canonRepr, userValues) };
  },
};
