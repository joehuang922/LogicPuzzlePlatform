import { AnswerExtractor } from "../types/puzzle";
import { lRingExtractor } from "./lRing";

/** Double L-Ring (type 68) stores its loop exactly as L-Ring does: {edges: {h, v}}. */
export const doubleLRingExtractor: AnswerExtractor = {
  puzzleType: 68,
  extract: lRingExtractor.extract,
};
