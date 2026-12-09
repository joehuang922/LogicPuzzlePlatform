import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { DumbbellCanon } from "../types/canon";
import { fromValues } from "../components/dumbbellRules";

export const dumbbellExtractor: AnswerExtractor = {
  puzzleType: 57,

  // { dumbbells: [[r1, c1, r2, c2], ...], marks } from "d:r1,c1,r2,c2" and "x:r,c" values.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as DumbbellCanon;
    return fromValues(canonRepr.cells.length, canonRepr.cells[0].length, userValues);
  },
};
