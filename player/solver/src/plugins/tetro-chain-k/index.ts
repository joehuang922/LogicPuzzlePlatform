import { SatPlugin } from "../../types";
import { TetroChainKCanon, classifyTetroChainK } from "./sat";

/** Tetro Chain K (type 50). solution_repr is { states }, without the player's dots. */
export const tetroChainKPlugin: SatPlugin<TetroChainKCanon, { states: number[][] }> = {
  puzzleType: 50,
  classify: classifyTetroChainK,
};
