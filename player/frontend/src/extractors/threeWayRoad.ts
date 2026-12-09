import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { ThreeWayRoadCanon } from "../types/canon";
import { fromValues } from "../components/threeWayRoadRules";

export const threeWayRoadExtractor: AnswerExtractor = {
  puzzleType: 56,

  // { states }: height x width, 0 unset, 1 shaded, 2 dot (marked white), from "col,row" values.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as ThreeWayRoadCanon;
    return { states: fromValues(canonRepr, userValues) };
  },
};
