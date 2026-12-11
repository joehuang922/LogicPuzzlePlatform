import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { DotPlateCanon, DotPlateAnswer } from "../types/canon";
import DotPlateBoard from "../components/DotPlateBoard";
import { answerToValues } from "../components/dotPlateRules";

export const dotPlateRenderer: PuzzleRenderer = {
  puzzleType: 59,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canonRepr = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as DotPlateCanon;
    const savedAnswer = state.playerGrid as unknown as DotPlateAnswer | undefined;
    const initialUserValues = state.restoreValues ?? answerToValues(canonRepr, savedAnswer);
    return (
      <DotPlateBoard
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
