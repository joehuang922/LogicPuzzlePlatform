import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { ChainBlockCanon } from "../types/canon";
import { answerStates, fromValues } from "../components/chainBlockRules";

export const chainBlockExtractor: AnswerExtractor = {
  puzzleType: 51,

  // { states }: rows x cols, 0 unset, 1 shaded, 2 dot, from "col,row" values; clue cells 1.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as ChainBlockCanon;
    return { states: answerStates(canonRepr, fromValues(canonRepr, userValues)) };
  },
};
