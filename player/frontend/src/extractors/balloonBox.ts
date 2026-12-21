import { PuzzleDefinition, AnswerExtractor } from "../types/puzzle";
import { BalloonBoxCanon } from "../types/canon";
import { toAnswer } from "../components/balloonBoxRules";

export const balloonBoxExtractor: AnswerExtractor = {
  puzzleType: 70,

  // userValues "h:r,c" / "v:r,c" string segments, "wh:r,c" / "wv:r,c" balloon walls.
  extract(puzzle: PuzzleDefinition, userValues: Record<string, number>) {
    const canonRepr = (typeof puzzle.canonRepr === "string"
      ? JSON.parse(puzzle.canonRepr)
      : puzzle.canonRepr) as BalloonBoxCanon;
    const { lines, walls } = toAnswer(canonRepr, userValues);
    return { lines, walls };
  },
};
