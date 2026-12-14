import { useCallback, useMemo } from "react";
import { sudokuDims, sudokuGeometry, SudokuDims } from "@puzzle/solver";
import { UnequalSudokuCanon } from "../types/canon";
import { InequalitySign } from "./gapGrid";
import GapSudokuBoard, { GapClueProps } from "./GapSudokuBoard";

interface UnequalSudokuBoardProps {
  canon: UnequalSudokuCanon;
  initialUserValues?: Record<string, number>;
  // Pencil-mark candidates keyed by "col,row"; each an ascending digit list.
  initialNotes?: Record<string, number[]>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  liveValidate?: boolean;
  readonly?: boolean;
}

const RED = "#d32f2f";

/** Does `a <sign> b` hold? sign 1: a < b, 2: a > b. An empty cell (0) never breaks it. */
export function signHolds(sign: number, a: number, b: number): boolean {
  if (a === 0 || b === 0) return true;
  if (sign === 1) return a < b;
  if (sign === 2) return a > b;
  return true;
}

/** The board's shape: N x N, boxes per room_width / room_height, or none. */
export function unequalDims(canon: UnequalSudokuCanon): SudokuDims {
  return sudokuDims(canon);
}

/**
 * Conflicts on a (partly) filled N x N grid: cells repeating a digit in a row, column or
 * box (if the board has boxes), or sitting on either side of a broken sign; and the
 * broken signs themselves, keyed "r:row,col" (right gap) / "d:row,col" (down gap).
 */
export function unequalSudokuConflicts(
  grid: number[][],
  canon: UnequalSudokuCanon
): { cells: Set<string>; signs: Set<string> } {
  const cells = new Set<string>();
  const signs = new Set<string>();
  const dims = unequalDims(canon);
  const n = dims.size;
  for (const unit of sudokuGeometry(dims).units) {
    const seen = new Map<number, [number, number][]>();
    for (const id of unit) {
      const [r, c] = [Math.floor(id / n), id % n];
      const v = grid[r]?.[c] ?? 0;
      if (!v) continue;
      if (!seen.has(v)) seen.set(v, []);
      seen.get(v)!.push([r, c]);
    }
    for (const list of seen.values()) {
      if (list.length > 1) list.forEach(([r, c]) => cells.add(`${c},${r}`));
    }
  }
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (c < n - 1 && !signHolds(canon.right[r]?.[c] ?? 0, grid[r][c], grid[r][c + 1])) {
        signs.add(`r:${r},${c}`);
        cells.add(`${c},${r}`);
        cells.add(`${c + 1},${r}`);
      }
      if (r < n - 1 && !signHolds(canon.down[r]?.[c] ?? 0, grid[r][c], grid[r + 1][c])) {
        signs.add(`d:${r},${c}`);
        cells.add(`${c},${r}`);
        cells.add(`${c},${r + 1}`);
      }
    }
  }
  return { cells, signs };
}

/** The gap grid board with inequality signs in the gaps (GapSudokuBoard). */
export default function UnequalSudokuBoard({ canon, ...rest }: UnequalSudokuBoardProps) {
  const dims = useMemo(() => unequalDims(canon), [canon]);
  const findConflicts = useCallback((grid: number[][]) => {
    const { cells, signs } = unequalSudokuConflicts(grid, canon);
    return { cells, gaps: signs };
  }, [canon]);
  const renderGap = useCallback(
    ({ row, col, horizontal, cx, cy, error }: GapClueProps) => (
      <InequalitySign
        cx={cx}
        cy={cy}
        horizontal={horizontal}
        sign={(horizontal ? canon.right : canon.down)[row]?.[col] ?? 0}
        color={error ? RED : undefined}
      />
    ),
    [canon]
  );
  return (
    <GapSudokuBoard
      puzzleType={29}
      canon={canon}
      dims={dims}
      findConflicts={findConflicts}
      renderGap={renderGap}
      noteModeKey="unequalSudoku.noteMode"
      hintSource="the board and its signs"
      {...rest}
    />
  );
}
