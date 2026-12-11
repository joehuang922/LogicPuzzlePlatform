import { AnswerExtractor } from "../types/puzzle";
import { kakuroExtractor } from "./kakuro";

/** Block Kakuro (type 62): kakuro's `{ values }` answer; blocks add no player input. */
export const blockKakuroExtractor: AnswerExtractor = {
  puzzleType: 62,
  extract: kakuroExtractor.extract,
};
