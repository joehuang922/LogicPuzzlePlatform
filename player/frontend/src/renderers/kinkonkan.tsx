import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { KinkonkanCanon, KinkonkanAnswer } from "../types/canon";
import KinkonkanBoard from "../components/KinkonkanBoard";
import { DOT, toValues } from "../components/kinkonkanRules";

function extractUserValues(savedAnswer: KinkonkanAnswer | undefined): Record<string, number> {
  if (!savedAnswer || !savedAnswer.mirrors) return {};
  return toValues(savedAnswer.mirrors.map((row, r) => row.map((x, c) => x || (savedAnswer.marks?.[r]?.[c] === 1 ? DOT : 0))));
}

export const kinkonkanRenderer: PuzzleRenderer = {
  puzzleType: 78,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canonRepr = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as KinkonkanCanon;
    const savedAnswer = state.playerGrid as unknown as KinkonkanAnswer | undefined;
    const initialUserValues = state.restoreValues ?? extractUserValues(savedAnswer);
    return (
      <KinkonkanBoard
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
