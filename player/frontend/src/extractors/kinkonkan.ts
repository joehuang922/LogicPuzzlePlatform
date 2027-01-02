import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { KinkonkanCanon } from "../types/canon";
import { DOT, dims, fromValues } from "../components/kinkonkanRules";

export const kinkonkanExtractor: AnswerExtractor = {
  puzzleType: 78,

  // { mirrors, marks } from "c:r,c" -> 1 "/", 2 "\", 3 •.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as KinkonkanCanon;
    const { rows, cols } = dims(canonRepr);
    const cells = fromValues(rows, cols, userValues);
    return {
      mirrors: cells.map((row) => row.map((x) => (x === DOT ? 0 : x))),
      marks: cells.map((row) => row.map((x) => (x === DOT ? 1 : 0))),
    };
  },
};
