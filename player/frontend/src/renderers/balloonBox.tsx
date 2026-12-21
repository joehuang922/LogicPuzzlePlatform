import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { BalloonBoxCanon, BalloonBoxAnswer } from "../types/canon";
import BalloonBoxBoard from "../components/BalloonBoxBoard";
import { answerToValues } from "../components/balloonBoxRules";

export const balloonBoxRenderer: PuzzleRenderer = {
  puzzleType: 70,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canonRepr = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as BalloonBoxCanon;
    const savedAnswer = state.playerGrid as unknown as BalloonBoxAnswer | undefined;
    const initialUserValues =
      state.restoreValues ?? (savedAnswer?.lines && savedAnswer?.walls ? answerToValues(savedAnswer) : {});
    return (
      <BalloonBoxBoard
        canon={canonRepr}
        initialUserValues={initialUserValues}
        onValuesChange={onValuesChange}
        onComplete={onComplete}
        liveValidate={liveValidate}
      />
    );
  },

  handleInput(state: PuzzleState, _action: PlayerAction) {
    return state;
  },

  checkSolution(_state: PuzzleState, _puzzle: PuzzleDefinition) {
    return false;
  },
};
