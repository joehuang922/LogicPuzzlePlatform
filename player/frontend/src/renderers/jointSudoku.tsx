import { PuzzleDefinition, PuzzleRenderer, PuzzleState, PlayerAction } from "../types/puzzle";
import { JointSudokuCanon, JointSudokuAnswer } from "../types/canon";
import JointSudokuBoard from "../components/JointSudokuBoard";

// Saved answers merge givens with the player's digits; restore only the player's.
function extractUserValues(hints: number[][], answer: number[][] | undefined): Record<string, number> {
  if (!answer) return {};
  const values: Record<string, number> = {};
  const N = hints.length;
  for (let row = 0; row < N; row++) {
    for (let col = 0; col < N; col++) {
      const ansVal = answer[row]?.[col] ?? 0;
      if ((hints[row]?.[col] ?? 0) === 0 && ansVal > 0 && ansVal <= N) values[`${col},${row}`] = ansVal;
    }
  }
  return values;
}

function extractNotes(hints: number[][], notes: number[][][] | undefined): Record<string, number[]> {
  if (!notes) return {};
  const result: Record<string, number[]> = {};
  const N = hints.length;
  for (let row = 0; row < N; row++) {
    for (let col = 0; col < N; col++) {
      const cell = notes[row]?.[col];
      if ((hints[row]?.[col] ?? 0) === 0 && Array.isArray(cell) && cell.length > 0) {
        result[`${col},${row}`] = cell.filter((d) => d >= 1 && d <= N);
      }
    }
  }
  return result;
}

// An undo/redo restore is the board's flat value map: digits under "col,row", notes
// under "n:col,row:digit" -> 1. Split it back into the board's two seeds.
function splitRestore(flat: Record<string, number>): { values: Record<string, number>; notes: Record<string, number[]> } {
  const values: Record<string, number> = {};
  const notes: Record<string, number[]> = {};
  for (const [key, val] of Object.entries(flat)) {
    if (key.startsWith("n:")) {
      if (val !== 1) continue;
      const [cell, digit] = key.slice(2).split(":");
      (notes[cell] ??= []).push(Number(digit));
    } else if (val > 0) {
      values[key] = val;
    }
  }
  for (const list of Object.values(notes)) list.sort((a, b) => a - b);
  return { values, notes };
}

export const jointSudokuRenderer: PuzzleRenderer = {
  puzzleType: 64,

  render(puzzle: PuzzleDefinition, state: PuzzleState, onValuesChange?: (values: Record<string, number>) => void, onComplete?: () => void, liveValidate?: boolean) {
    const canon = (typeof puzzle.canonRepr === "string" ? JSON.parse(puzzle.canonRepr) : puzzle.canonRepr) as JointSudokuCanon;
    const saved = state.playerGrid as unknown as JointSudokuAnswer | undefined;
    const restored = state.restoreValues ? splitRestore(state.restoreValues) : null;
    return (
      <JointSudokuBoard
        canon={canon}
        initialUserValues={restored?.values ?? extractUserValues(canon.hints, saved?.hints)}
        initialNotes={restored?.notes ?? extractNotes(canon.hints, saved?.notes)}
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
