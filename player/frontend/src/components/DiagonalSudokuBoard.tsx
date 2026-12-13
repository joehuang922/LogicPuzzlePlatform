import SudokuBoard from "./SudokuBoard";
import { DiagonalSudokuCanon } from "../types/canon";

interface DiagonalSudokuBoardProps {
  canon: DiagonalSudokuCanon;
  initialUserValues?: Record<string, number>;
  // Pencil-mark candidates keyed by "col,row"; each an ascending digit list.
  initialNotes?: Record<string, number[]>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  liveValidate?: boolean;
  readonly?: boolean;
}

/**
 * Diagonal sudoku (type 63): the 9x9 sudoku board with the two main diagonals drawn
 * dotted and counted as units. Input, notes, conflicts (rows, columns, boxes,
 * diagonals), completion and the Hint button (solver type 63) all come from SudokuBoard.
 */
export default function DiagonalSudokuBoard({ canon, ...rest }: DiagonalSudokuBoardProps) {
  return <SudokuBoard hints={canon.hints} diagonals {...rest} />;
}
