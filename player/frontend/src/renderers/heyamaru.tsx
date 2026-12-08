import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { HeyamaruCanon, HeyamaruAnswer } from "../types/canon";
import HeyamaruBoard from "../components/HeyamaruBoard";
import { toValues } from "../components/heyamaruRules";

function extractUserValues(savedAnswer: HeyamaruAnswer | undefined): Record<string, number> {
  if (!savedAnswer?.states) return {};
  return toValues(savedAnswer.states);
}

export const heyamaruRenderer: PuzzleRenderer = {
  puzzleType: 55,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canonRepr = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as HeyamaruCanon;
    const savedAnswer = state.playerGrid as unknown as HeyamaruAnswer | undefined;
    const initialUserValues = state.restoreValues ?? extractUserValues(savedAnswer);
    return (
      <HeyamaruBoard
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
