import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { colorNonogramAnswer, parseColorNonogramCanon } from "../components/colorNonogramRules";

export const colorNonogramExtractor: AnswerExtractor = {
  puzzleType: 71,

  // Crosses are kept as well as colors, so a reload restores the player's marks.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    return { ...colorNonogramAnswer(parseColorNonogramCanon(puzzle.canonRepr), userValues) };
  },
};
