import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { NikuzukeCanon, NikuzukeAnswer } from "../types/canon";
import NikuzukeBoard from "../components/NikuzukeBoard";
import { toValues } from "../components/nikuzukeRules";

function extractUserValues(savedAnswer: NikuzukeAnswer | undefined): Record<string, number> {
  if (!savedAnswer?.grids) return {};
  return toValues(savedAnswer.grids);
}

export const nikuzukeRenderer: PuzzleRenderer = {
  puzzleType: 54,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canonRepr = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as NikuzukeCanon;
    const savedAnswer = state.playerGrid as unknown as NikuzukeAnswer | undefined;
    const initialUserValues = state.restoreValues ?? extractUserValues(savedAnswer);
    return (
      <NikuzukeBoard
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
