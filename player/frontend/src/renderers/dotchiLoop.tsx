import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { DotchiLoopCanon, DotchiLoopAnswer } from "../types/canon";
import DotchiLoopBoard from "../components/DotchiLoopBoard";
import { toValues } from "../components/dotchiLoopRules";

function extractUserValues(savedAnswer: DotchiLoopAnswer | undefined): Record<string, number> {
  if (!savedAnswer || !savedAnswer.edges) return {};
  return toValues(savedAnswer.edges, savedAnswer.marks ?? []);
}

export const dotchiLoopRenderer: PuzzleRenderer = {
  puzzleType: 77,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canonRepr = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as DotchiLoopCanon;
    const savedAnswer = state.playerGrid as unknown as DotchiLoopAnswer | undefined;
    const initialUserValues = state.restoreValues ?? extractUserValues(savedAnswer);
    return (
      <DotchiLoopBoard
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
