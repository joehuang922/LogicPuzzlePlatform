import { SolverPlugin } from "../../types";
import { MinusRoomCanon, MinusRoomModel } from "./model";
import { classifyMinusRoom } from "./sat";

/**
 * Minus Room (type 39), gate only: a SAT encoding (`sat.ts`). solution_repr is the answer
 * shape { numbers }.
 */
export const minusRoomPlugin: SolverPlugin<MinusRoomCanon> = {
  puzzleType: 39,
  buildModel: (canon) => MinusRoomModel.fromCanon(canon),
  classify: (canon, budget) => classifyMinusRoom(canon, budget),
  serializeSolution: (numbers) => ({ numbers }),
};

export type { MinusRoomCanon };
export { MinusRoomModel, classifyMinusRoom };
