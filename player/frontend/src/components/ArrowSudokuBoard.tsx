import SudokuBoard from "./SudokuBoard";
import { ArrowSudokuCanon } from "../types/canon";

interface ArrowSudokuBoardProps {
  canon: ArrowSudokuCanon;
  initialUserValues?: Record<string, number>;
  // Pencil-mark candidates keyed by "col,row"; each an ascending digit list.
  initialNotes?: Record<string, number[]>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  liveValidate?: boolean;
  readonly?: boolean;
}

/**
 * Arrow sudoku (type 72): the 9x9 sudoku board with the canon's arrows drawn under the
 * digits. Input, notes, conflicts (rows, columns, boxes, and arrows whose sum is broken),
 * completion and the Hint button (solver type 72) all come from SudokuBoard.
 */
export default function ArrowSudokuBoard({ canon, ...rest }: ArrowSudokuBoardProps) {
  return <SudokuBoard hints={canon.hints} arrows={canon.arrows} {...rest} />;
}
