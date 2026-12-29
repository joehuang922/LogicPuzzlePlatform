import { SatPlugin } from "../../types";
import { WhimsicalKnightCanon, classifyWhimsicalKnight } from "./sat";

/** Whimsical Knight (type 37). solution_repr is { segments }, pairs of dots in order. */
export const whimsicalKnightPlugin: SatPlugin<WhimsicalKnightCanon, { segments: number[][][] }> = {
  puzzleType: 37,
  classify: classifyWhimsicalKnight,
};
