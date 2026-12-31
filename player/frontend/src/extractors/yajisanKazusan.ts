import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { YajisanKazusanCanon } from "../types/canon";
import { fromValues } from "../components/yajisanKazusanRules";

export const yajisanKazusanExtractor: AnswerExtractor = {
  puzzleType: 75,

  // { states }: rows x cols, 0 unset, 1 shaded, 2 dot, from "col,row" values.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as YajisanKazusanCanon;
    return { states: fromValues(canonRepr, userValues) };
  },
};
