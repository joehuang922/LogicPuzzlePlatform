import { SolverPlugin } from "../../types";
import { SinkaminoModel, SinkaminoCanon, SinkaminoSolution } from "./model";
import { classifySinkamino } from "./sat";

/**
 * Sinkamino (type 31), gate only: a SAT encoding (`sat.ts`). solution_repr is the answer
 * shape { states }: 1 on the squares the player places, 0 elsewhere (givens included).
 */
export const sinkaminoPlugin: SolverPlugin<SinkaminoCanon, unknown, SinkaminoSolution> = {
  puzzleType: 31,
  buildModel: (canon) => SinkaminoModel.fromCanon(canon),
  classify: (canon, budget) => classifySinkamino(canon, budget),
  serializeSolution: (solution) => solution,
};

export type { SinkaminoCanon, SinkaminoSolution };
export { SinkaminoModel, classifySinkamino };
