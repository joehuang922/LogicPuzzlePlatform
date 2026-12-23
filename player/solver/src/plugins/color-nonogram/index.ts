import { SolverPlugin } from "../../types";
import { ColorNonogramBoard } from "./board";
import { ColorNonogramCanon, ColorNonogramModel } from "./model";
import { COLOR_NONOGRAM_TECHNIQUES } from "./techniques";

export const colorNonogramPlugin: SolverPlugin<ColorNonogramCanon, ColorNonogramBoard> = {
  puzzleType: 71,
  buildModel: (canon) => ColorNonogramModel.fromCanon(canon),
  // { cells }: rows x cols, 0 = empty, 1..n = that palette color.
  serializeSolution: (grid) => ({ cells: grid }),
  buildBoard: (canon, values) => ColorNonogramBoard.build(canon, values),
  techniques: COLOR_NONOGRAM_TECHNIQUES,
};

export { ColorNonogramModel, ColorNonogramBoard };
export { colorTotals } from "./model";
export type { ColorNonogramCanon, ColorRun } from "./model";
export { lineStatus as colorLineStatus, CLIENT_CROSSED as COLOR_NONOGRAM_CROSSED } from "./board";
export type { RunStatus } from "./board";
export { revealStep as colorNonogramRevealStep } from "./techniques";
