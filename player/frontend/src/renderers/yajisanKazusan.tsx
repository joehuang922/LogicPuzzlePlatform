import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { YajisanKazusanCanon, YajisanKazusanAnswer } from "../types/canon";
import YajisanKazusanBoard from "../components/YajisanKazusanBoard";
import { toValues } from "../components/yajisanKazusanRules";

function extractUserValues(savedAnswer: YajisanKazusanAnswer | undefined): Record<string, number> {
  if (!savedAnswer || !savedAnswer.states) return {};
  return toValues(savedAnswer.states);
}

export const yajisanKazusanRenderer: PuzzleRenderer = {
  puzzleType: 75,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canonRepr = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as YajisanKazusanCanon;
    const savedAnswer = state.playerGrid as unknown as YajisanKazusanAnswer | undefined;
    const initialUserValues = state.restoreValues ?? extractUserValues(savedAnswer);
    return (
      <YajisanKazusanBoard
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
