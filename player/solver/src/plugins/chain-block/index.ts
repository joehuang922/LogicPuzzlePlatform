import { SatPlugin } from "../../types";
import { ChainBlockCanon, classifyChainBlock } from "./sat";

/** Chain Block (type 51). solution_repr is { states }, clue cells 1, without the player's dots. */
export const chainBlockPlugin: SatPlugin<ChainBlockCanon, { states: number[][] }> = {
  puzzleType: 51,
  classify: classifyChainBlock,
};
