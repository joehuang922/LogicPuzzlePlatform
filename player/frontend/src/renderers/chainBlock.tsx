import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { ChainBlockCanon, ChainBlockAnswer } from "../types/canon";
import ChainBlockBoard from "../components/ChainBlockBoard";
import { toValues } from "../components/chainBlockRules";

function extractUserValues(canon: ChainBlockCanon, savedAnswer: ChainBlockAnswer | undefined): Record<string, number> {
  if (!savedAnswer || !savedAnswer.states) return {};
  return toValues(canon, savedAnswer.states);
}

export const chainBlockRenderer: PuzzleRenderer = {
  puzzleType: 51,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canonRepr = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as ChainBlockCanon;
    const savedAnswer = state.playerGrid as unknown as ChainBlockAnswer | undefined;
    const initialUserValues = state.restoreValues ?? extractUserValues(canonRepr, savedAnswer);
    return (
      <ChainBlockBoard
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
