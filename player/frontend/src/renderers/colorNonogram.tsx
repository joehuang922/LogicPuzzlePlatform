import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { ColorNonogramAnswer } from "../types/canon";
import ColorNonogramBoard from "../components/ColorNonogramBoard";
import { colorNonogramValues, parseColorNonogramCanon } from "../components/colorNonogramRules";

export const colorNonogramRenderer: PuzzleRenderer = {
  puzzleType: 71,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const saved = state.playerGrid as unknown as ColorNonogramAnswer | undefined;
    // Gate-computed solution for the reveal hint. Stored as { cells: grid }.
    const solution = (typeof puzzle.solutionRepr === "string" ? JSON.parse(puzzle.solutionRepr) : puzzle.solutionRepr) as { cells?: number[][] } | null | undefined;
    return (
      <ColorNonogramBoard
        canon={parseColorNonogramCanon(puzzle.canonRepr)}
        initialUserValues={state.restoreValues ?? colorNonogramValues(saved)}
        solution={solution?.cells ?? null}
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
