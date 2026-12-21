import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { NumberSkeletonCanon, NumberSkeletonAnswer } from "../types/canon";
import NumberSkeletonBoard from "../components/NumberSkeletonBoard";
import { findSlots, valuesFromAnswer } from "../components/numberSkeletonRules";

export const numberSkeletonRenderer: PuzzleRenderer = {
  puzzleType: 69,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canonRepr = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as NumberSkeletonCanon;
    const savedAnswer = state.playerGrid as unknown as NumberSkeletonAnswer | undefined;
    // userValues "p:<slot>" -> number index + 1, slots numbered from the canon.
    const initialUserValues = state.restoreValues ?? valuesFromAnswer(findSlots(canonRepr.cells), savedAnswer?.placements);
    return (
      <NumberSkeletonBoard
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
