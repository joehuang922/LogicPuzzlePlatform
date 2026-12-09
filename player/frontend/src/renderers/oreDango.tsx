import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { OreDangoCanon, OreDangoAnswer } from "../types/canon";
import OreDangoBoard from "../components/OreDangoBoard";
import { toValues } from "../components/oreDangoRules";

function extractUserValues(savedAnswer: OreDangoAnswer | undefined): Record<string, number> {
  if (!savedAnswer?.states) return {};
  return toValues(savedAnswer.states);
}

export const oreDangoRenderer: PuzzleRenderer = {
  puzzleType: 58,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canonRepr = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as OreDangoCanon;
    const savedAnswer = state.playerGrid as unknown as OreDangoAnswer | undefined;
    const initialUserValues = state.restoreValues ?? extractUserValues(savedAnswer);
    return (
      <OreDangoBoard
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
