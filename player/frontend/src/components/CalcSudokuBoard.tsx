import { useCallback, useMemo } from "react";
import { CalcSudokuCanon } from "../types/canon";
import { GAP, InequalitySign } from "./gapGrid";
import GapSudokuBoard, { GapClueProps } from "./GapSudokuBoard";
import { calcDims, calcSudokuConflicts, gapNumber, gapSign } from "./calcSudokuRules";

interface CalcSudokuBoardProps {
  canon: CalcSudokuCanon;
  initialUserValues?: Record<string, number>;
  // Pencil-mark candidates keyed by "col,row"; each an ascending digit list.
  initialNotes?: Record<string, number[]>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  liveValidate?: boolean;
  readonly?: boolean;
}

const RED = "#d32f2f";
const CLUE_INK = "#3a2430";

/**
 * A sum or difference in a gap: a small bold number centred in it, the difference with
 * its minus sign as printed. Two characters ("16", "-3") overhang a horizontal gap a
 * little into the squares' margins, as in print.
 */
export function GapNumber({ cx, cy, value, color = CLUE_INK }: { cx: number; cy: number; value: number; color?: string }) {
  if (!value) return null;
  const label = value < 0 ? `\u2212${-value}` : String(value);
  return (
    <text
      x={cx}
      y={cy}
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={GAP * 0.72}
      fontWeight="bold"
      fill={color}
      pointerEvents="none"
      style={{ userSelect: "none" }}
    >
      {label}
    </text>
  );
}

/** One gap's clue: a sign, a number, or nothing. */
export function CalcGapClue({
  canon,
  row,
  col,
  horizontal,
  cx,
  cy,
  color,
}: {
  canon: CalcSudokuCanon;
  row: number;
  col: number;
  horizontal: boolean;
  cx: number;
  cy: number;
  color?: string;
}) {
  const num = gapNumber(canon, row, col, horizontal);
  if (num !== 0) return <GapNumber cx={cx} cy={cy} value={num} color={color} />;
  return <InequalitySign cx={cx} cy={cy} horizontal={horizontal} sign={gapSign(canon, row, col, horizontal)} color={color} />;
}

/** The gap grid board with signs, sums and differences in the gaps (GapSudokuBoard). */
export default function CalcSudokuBoard({ canon, ...rest }: CalcSudokuBoardProps) {
  const dims = useMemo(() => calcDims(canon), [canon]);
  const findConflicts = useCallback((grid: number[][]) => calcSudokuConflicts(grid, canon), [canon]);
  const renderGap = useCallback(
    ({ row, col, horizontal, cx, cy, error }: GapClueProps) => (
      <CalcGapClue
        canon={canon}
        row={row}
        col={col}
        horizontal={horizontal}
        cx={cx}
        cy={cy}
        color={error ? RED : undefined}
      />
    ),
    [canon]
  );
  return (
    <GapSudokuBoard
      puzzleType={66}
      canon={canon}
      dims={dims}
      findConflicts={findConflicts}
      renderGap={renderGap}
      noteModeKey="calcSudoku.noteMode"
      hintSource="the board and its clues"
      {...rest}
    />
  );
}
