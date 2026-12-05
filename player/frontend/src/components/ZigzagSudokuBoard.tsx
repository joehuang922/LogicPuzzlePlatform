import SudokuBoard from "./SudokuBoard";
import { ZigzagSudokuCanon } from "../types/canon";

interface ZigzagSudokuBoardProps {
  canon: ZigzagSudokuCanon;
  initialUserValues?: Record<string, number>;
  // Pencil-mark candidates keyed by "col,row"; each an ascending digit list.
  initialNotes?: Record<string, number[]>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  liveValidate?: boolean;
  readonly?: boolean;
}

/**
 * Zigzag sudoku (type 52): the sudoku board with the canon's irregular rooms in place of
 * the 3x3 boxes. Input, notes, conflicts (rows, columns, rooms), completion and the Hint
 * button (solver type 52) all come from SudokuBoard.
 */
export default function ZigzagSudokuBoard({ canon, ...rest }: ZigzagSudokuBoardProps) {
  return <SudokuBoard hints={canon.hints} edges={canon.edges} {...rest} />;
}
