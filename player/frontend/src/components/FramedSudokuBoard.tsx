import { useMemo } from "react";
import SudokuBoard from "./SudokuBoard";
import { FramedSudokuCanon } from "../types/canon";

interface FramedSudokuBoardProps {
  canon: FramedSudokuCanon;
  initialUserValues?: Record<string, number>;
  // Pencil-mark candidates keyed by "col,row"; each an ascending digit list.
  initialNotes?: Record<string, number[]>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  liveValidate?: boolean;
  readonly?: boolean;
}

/**
 * Framed sudoku (type 65): the 9x9 sudoku board with the canon's sum cages drawn dashed
 * and inset, each sum in its cage's first cell. Input, notes, conflicts (rows, columns,
 * boxes, and cages whose sum is broken), completion and the Hint button (solver type 65)
 * all come from SudokuBoard.
 */
export default function FramedSudokuBoard({ canon, ...rest }: FramedSudokuBoardProps) {
  const cages = useMemo(() => ({ sums: canon.sums, edges: canon.edges }), [canon.sums, canon.edges]);
  return <SudokuBoard hints={canon.hints} cages={cages} {...rest} />;
}
