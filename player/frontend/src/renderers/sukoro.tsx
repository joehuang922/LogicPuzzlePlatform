import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { SukoroCanon, SukoroAnswer } from "../types/canon";
import SukoroBoard from "../components/SukoroBoard";
import { fromAnswer } from "../components/sukoroRules";

export const sukoroRenderer: PuzzleRenderer = {
  puzzleType: 74,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canonRepr = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as SukoroCanon;
    const savedAnswer = state.playerGrid as unknown as SukoroAnswer | undefined;
    const initialUserValues = state.restoreValues ?? fromAnswer(canonRepr, savedAnswer);
    return (
      <SukoroBoard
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
