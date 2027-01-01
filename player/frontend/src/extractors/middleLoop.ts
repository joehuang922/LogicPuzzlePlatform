import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { MiddleLoopCanon } from "../types/canon";
import { fromValues } from "../components/middleLoopRules";

export const middleLoopExtractor: AnswerExtractor = {
  puzzleType: 76,

  // { edges: { h, v }, marks } from "h:r,c" / "v:r,c" segments and "m:r,c" marks.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as MiddleLoopCanon;
    const { loop, marks } = fromValues(canonRepr.height, canonRepr.width, userValues);
    return { edges: loop, marks };
  },
};
