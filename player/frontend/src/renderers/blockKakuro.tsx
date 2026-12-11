import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { BlockKakuroCanon } from "../types/canon";
import BlockKakuroBoard from "../components/BlockKakuroBoard";

/** The saved `{ values }` answer as the board's "col,row" digits (kakuro's keys). */
function extractUserValues(canon: BlockKakuroCanon, savedAnswer: { values?: number[][] } | undefined): Record<string, number> {
  if (!savedAnswer?.values) return {};
  const values: Record<string, number> = {};
  canon.cells.forEach((row, r) =>
    row.forEach((cell, c) => {
      const val = savedAnswer.values?.[r]?.[c] ?? 0;
      if (cell.type === "empty" && val >= 1 && val <= 9) values[`${c},${r}`] = val;
    })
  );
  return values;
}

export const blockKakuroRenderer: PuzzleRenderer = {
  puzzleType: 62,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canon = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as BlockKakuroCanon;
    const savedAnswer = state.playerGrid as { values?: number[][] } | undefined;
    const initialUserValues = state.restoreValues ?? extractUserValues(canon, savedAnswer);
    return (
      <BlockKakuroBoard
        canon={canon}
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
