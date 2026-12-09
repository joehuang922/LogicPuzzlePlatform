import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { DumbbellCanon, DumbbellAnswer } from "../types/canon";
import DumbbellBoard from "../components/DumbbellBoard";
import { Dumbbell, toValues } from "../components/dumbbellRules";

function extractUserValues(savedAnswer: DumbbellAnswer | undefined): Record<string, number> {
  if (!savedAnswer || !Array.isArray(savedAnswer.dumbbells)) return {};
  return toValues(savedAnswer.dumbbells as Dumbbell[], savedAnswer.marks ?? []);
}

export const dumbbellRenderer: PuzzleRenderer = {
  puzzleType: 57,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canonRepr = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as DumbbellCanon;
    const savedAnswer = state.playerGrid as unknown as DumbbellAnswer | undefined;
    const initialUserValues = state.restoreValues ?? extractUserValues(savedAnswer);
    return (
      <DumbbellBoard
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
