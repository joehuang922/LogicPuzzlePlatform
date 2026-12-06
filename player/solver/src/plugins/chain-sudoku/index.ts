import { SolverPlugin } from "../../types";
import { UnitBoard } from "../sudoku/units";
import { UnitModel } from "../sudoku/unitModel";
import { SUDOKU_TECHNIQUES } from "../sudoku/techniques";
import {
  CHAIN_STYLES,
  CHAIN_STYLE_NAMES,
  Chain,
  ChainFormatProblem,
  ChainLink,
  ChainLinkDir,
  ChainLinks,
  ChainSudokuCanon,
  buildChainBoard,
  chainGeometry,
  chainIds,
  chainLinks,
  chainSudokuFormatProblems,
  linkCells,
  linkShape,
  sudokuChains,
} from "./board";

/** Gate model for chain sudoku: the shared N x N unit model over rows, columns and chains. */
export const ChainSudokuModel = {
  fromCanon: (canon: ChainSudokuCanon): UnitModel => UnitModel.fromGeometry(chainGeometry(canon), canon.hints),
};

/**
 * Chain sudoku (type 53): the registration gate, and hints on the sudoku ladder over a
 * boxless N x N geometry whose box units are the chains. Cell ids are row * N + col.
 * solution_repr is `{ hints }`, the answer's shape, as sudoku.
 */
export const chainSudokuPlugin: SolverPlugin<ChainSudokuCanon, UnitBoard> = {
  puzzleType: 53,
  buildModel: (canon) => ChainSudokuModel.fromCanon(canon),
  serializeSolution: (grid) => ({ hints: grid }),
  buildBoard: (canon, values) => buildChainBoard(canon, values),
  techniques: SUDOKU_TECHNIQUES,
  withEliminations: (board, eliminations) => board.withEliminations(eliminations),
  describePlacement: (board, cell, value) => `${board.geo.cellLabel(cell)} is ${value}.`,
};

export type { ChainSudokuCanon, ChainLinks, ChainLink, ChainLinkDir, Chain, ChainFormatProblem };
export {
  CHAIN_STYLES,
  CHAIN_STYLE_NAMES,
  buildChainBoard,
  chainGeometry,
  chainIds,
  chainLinks,
  chainSudokuFormatProblems,
  linkCells,
  linkShape,
  sudokuChains,
};
