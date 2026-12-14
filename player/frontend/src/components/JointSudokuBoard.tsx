import { useCallback, useMemo } from "react";
import { JointSudokuCanon } from "../types/canon";
import { GAP, GAP_CELL } from "./gapGrid";
import GapSudokuBoard, { GapClueProps } from "./GapSudokuBoard";
import { jointDims, jointSudokuConflicts } from "./jointSudokuRules";

interface JointSudokuBoardProps {
  canon: JointSudokuCanon;
  initialUserValues?: Record<string, number>;
  // Pencil-mark candidates keyed by "col,row"; each an ascending digit list.
  initialNotes?: Record<string, number[]>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  liveValidate?: boolean;
  readonly?: boolean;
}

const RED = "#d32f2f";
const INK = "#222";
/** A joint's thickness: about an eighth of a cell, as the print's bar. */
const JOINT_WIDTH = GAP_CELL * 0.14;

/**
 * A joint in a gap: a thick bar across it joining the two squares' facing sides, or,
 * with `missing`, a thin red dash where a joint should be (an unjoined pair holding
 * consecutive digits). `horizontal`: the gap between left and right neighbours.
 */
export function JointBar({
  cx,
  cy,
  horizontal,
  color = INK,
  missing = false,
}: {
  cx: number;
  cy: number;
  horizontal: boolean;
  color?: string;
  missing?: boolean;
}) {
  // Reach half a stroke into each outline so the bar meets the squares.
  const half = GAP / 2 + 0.6;
  const [x1, y1, x2, y2] = horizontal ? [cx - half, cy, cx + half, cy] : [cx, cy - half, cx, cy + half];
  return (
    <line
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke={color}
      strokeWidth={missing ? 1.6 : JOINT_WIDTH}
      strokeDasharray={missing ? "3 2" : undefined}
      pointerEvents="none"
    />
  );
}

/** The gap grid board with joints between neighbours (GapSudokuBoard). */
export default function JointSudokuBoard({ canon, ...rest }: JointSudokuBoardProps) {
  const dims = useMemo(() => jointDims(canon), [canon]);
  const findConflicts = useCallback((grid: number[][]) => jointSudokuConflicts(grid, canon), [canon]);
  const renderGap = useCallback(
    ({ row, col, horizontal, cx, cy, error }: GapClueProps) => {
      const joined = ((horizontal ? canon.right : canon.down)[row]?.[col] ?? 0) === 1;
      if (joined) return <JointBar cx={cx} cy={cy} horizontal={horizontal} color={error ? RED : INK} />;
      return error ? <JointBar cx={cx} cy={cy} horizontal={horizontal} color={RED} missing /> : null;
    },
    [canon]
  );
  return (
    <GapSudokuBoard
      puzzleType={64}
      canon={canon}
      dims={dims}
      findConflicts={findConflicts}
      renderGap={renderGap}
      noteModeKey="jointSudoku.noteMode"
      hintSource="the board and its joints"
      {...rest}
    />
  );
}
