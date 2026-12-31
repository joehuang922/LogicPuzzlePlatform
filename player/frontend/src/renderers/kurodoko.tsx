import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { KurodokoCanon, KurodokoAnswer } from "../types/canon";
import KurodokoBoard from "../components/KurodokoBoard";
import { toValues } from "../components/kurodokoRules";

function extractUserValues(canon: KurodokoCanon, savedAnswer: KurodokoAnswer | undefined): Record<string, number> {
  if (!savedAnswer || !savedAnswer.states) return {};
  return toValues(canon, savedAnswer.states);
}

export const kurodokoRenderer: PuzzleRenderer = {
  puzzleType: 73,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canonRepr = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as KurodokoCanon;
    const savedAnswer = state.playerGrid as unknown as KurodokoAnswer | undefined;
    const initialUserValues = state.restoreValues ?? extractUserValues(canonRepr, savedAnswer);
    return (
      <KurodokoBoard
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
