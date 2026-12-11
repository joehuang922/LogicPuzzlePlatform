import { ProgressCalculator } from "./index";
import { computeKakuroProgress } from "./kakuro";

/** Block Kakuro (type 62): kakuro's progress, the share of empty cells with a digit. */
export const computeBlockKakuroProgress: ProgressCalculator = {
  puzzleType: 62,
  compute: computeKakuroProgress.compute,
};
