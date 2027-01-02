import { SatPlugin } from "../../types";
import { KinkonkanCanon, KinkonkanSolution, classifyKinkonkan } from "./sat";

/** Kinkonkan (type 78). solution_repr is { mirrors }, without the player's marks. */
export const kinkonkanPlugin: SatPlugin<KinkonkanCanon, KinkonkanSolution> = {
  puzzleType: 78,
  classify: classifyKinkonkan,
};
