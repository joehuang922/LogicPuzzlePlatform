import { useMemo } from "react";
import SudokuBoard from "./SudokuBoard";
import { DiffOneSudokuCanon } from "../types/canon";

interface DiffOneSudokuBoardProps {
  canon: DiffOneSudokuCanon;
  initialUserValues?: Record<string, number>;
  // Pencil-mark candidates keyed by "col,row"; each an ascending digit list.
  initialNotes?: Record<string, number[]>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  liveValidate?: boolean;
  readonly?: boolean;
}

/**
 * Diff-1 sudoku (type 67, 一差ナンプレ): the 9x9 sudoku board with the canon's double
 * lines drawn on the cell edges. Input, notes, conflicts (rows, columns, boxes, and
 * pairs the double lines break: diffOneSudokuRules.ts), completion and the Hint button
 * (solver type 67) all come from SudokuBoard.
 */
export default function DiffOneSudokuBoard({ canon, ...rest }: DiffOneSudokuBoardProps) {
  const joints = useMemo(() => ({ right: canon.right, down: canon.down }), [canon.right, canon.down]);
  return <SudokuBoard hints={canon.hints} joints={joints} {...rest} />;
}
