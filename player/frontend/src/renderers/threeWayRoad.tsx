import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { ThreeWayRoadCanon, ThreeWayRoadAnswer } from "../types/canon";
import ThreeWayRoadBoard from "../components/ThreeWayRoadBoard";
import { toValues } from "../components/threeWayRoadRules";

function extractUserValues(savedAnswer: ThreeWayRoadAnswer | undefined): Record<string, number> {
  if (!savedAnswer || !savedAnswer.states) return {};
  return toValues(savedAnswer.states);
}

export const threeWayRoadRenderer: PuzzleRenderer = {
  puzzleType: 56,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canonRepr = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as ThreeWayRoadCanon;
    const savedAnswer = state.playerGrid as unknown as ThreeWayRoadAnswer | undefined;
    const initialUserValues = state.restoreValues ?? extractUserValues(savedAnswer);
    return (
      <ThreeWayRoadBoard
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
