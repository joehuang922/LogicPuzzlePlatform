import { ProgressCalculator } from "./index";
import { computeLRingProgress } from "./lRing";

/**
 * Double L-Ring (type 68): satisfied arrows / all arrows, as in L-Ring. Arms run straight
 * through crossings, which L-Ring's arm walk already does. The two-loop rule counts only
 * for completion and Errors.
 */
export const computeDoubleLRingProgress: ProgressCalculator = {
  puzzleType: 68,
  compute: computeLRingProgress.compute,
};
