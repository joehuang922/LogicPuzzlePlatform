import { SatPlugin } from "../../types";
import { BalloonBoxCanon, BalloonBoxSolution, classifyBalloonBox } from "./sat";

/** Balloon Box (type 70). solution_repr is { lines, walls }, the shape answers are saved in. */
export const balloonBoxPlugin: SatPlugin<BalloonBoxCanon, BalloonBoxSolution> = {
  puzzleType: 70,
  classify: classifyBalloonBox,
};
