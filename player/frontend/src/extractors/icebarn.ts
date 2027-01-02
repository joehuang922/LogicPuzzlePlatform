import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { IcebarnCanon } from "../types/canon";
import { fromValues } from "../components/icebarnRules";

export const icebarnExtractor: AnswerExtractor = {
  puzzleType: 79,

  // { edges: { h, v }, marks } from "h:r,c" / "v:r,c" segments and "m:r,c" marks.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as IcebarnCanon;
    const { loop, marks } = fromValues(canonRepr.cells.length, canonRepr.cells[0].length, userValues);
    return { edges: loop, marks };
  },
};
