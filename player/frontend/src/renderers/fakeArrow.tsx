import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { FakeArrowCanon, FakeArrowAnswer } from "../types/canon";
import FakeArrowBoard from "../components/FakeArrowBoard";
import { answerToValues } from "../components/fakeArrowRules";

function extractUserValues(savedAnswer: FakeArrowAnswer | undefined): Record<string, number> {
  if (!savedAnswer || !savedAnswer.edges) return {};
  return answerToValues(savedAnswer);
}

export const fakeArrowRenderer: PuzzleRenderer = {
  puzzleType: 61,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canonRepr = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as FakeArrowCanon;
    const savedAnswer = state.playerGrid as unknown as FakeArrowAnswer | undefined;
    const initialUserValues = state.restoreValues ?? extractUserValues(savedAnswer);
    return (
      <FakeArrowBoard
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
