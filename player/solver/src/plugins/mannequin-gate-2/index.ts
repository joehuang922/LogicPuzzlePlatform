import { SatPlugin } from "../../types";
import { MannequinGate2Canon, classifyMannequinGate2 } from "./sat";

/** Mannequin Gate 2 (type 43). solution_repr is { shaded }, 0 or 1 per cell. */
export const mannequinGate2Plugin: SatPlugin<MannequinGate2Canon, { shaded: number[][] }> = {
  puzzleType: 43,
  classify: classifyMannequinGate2,
};
