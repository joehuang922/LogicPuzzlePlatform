import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { StaringArrows2Canon, StaringArrows2Answer } from "../types/canon";
import StaringArrows2Board from "../components/StaringArrows2Board";
import { answerToValues } from "../components/staringArrows2Rules";

export const staringArrows2Renderer: PuzzleRenderer = {
  puzzleType: 60,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canonRepr = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as StaringArrows2Canon;
    const savedAnswer = state.playerGrid as unknown as StaringArrows2Answer | undefined;
    const initialUserValues = state.restoreValues ?? answerToValues(canonRepr, savedAnswer);
    return (
      <StaringArrows2Board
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
