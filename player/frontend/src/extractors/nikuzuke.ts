import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { NikuzukeCanon } from "../types/canon";
import { fromValues } from "../components/nikuzukeRules";

export const nikuzukeExtractor: AnswerExtractor = {
  puzzleType: 54,

  // { grids: { h, v } } from "h:r,c" / "v:r,c" -> 1 border values.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as NikuzukeCanon;
    return { grids: fromValues(canonRepr, userValues) };
  },
};
