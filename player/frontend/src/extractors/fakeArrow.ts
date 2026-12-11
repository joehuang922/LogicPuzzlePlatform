import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { FakeArrowCanon } from "../types/canon";
import { toAnswer } from "../components/fakeArrowRules";

export const fakeArrowExtractor: AnswerExtractor = {
  puzzleType: 61,

  // { edges: { h, v }, fakes, marks } from "h:r,c" / "v:r,c" segments and the "m:r,c" cycle.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as FakeArrowCanon;
    const { edges, fakes, marks } = toAnswer(canonRepr, userValues);
    return { edges, fakes, marks };
  },
};
