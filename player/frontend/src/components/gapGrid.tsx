// Print-style "gap grid" layout shared by sudoku variants whose clues sit between
// neighbouring cells (unequal sudoku, and later variants): each cell is a separate
// outlined square, the clue lives in the gap between two squares, and each box sits on
// a tinted backing plate (checkerboard of two tints) so boxes read as groups. Any N x N
// board (the 9x9, 6x6 minis, ...) with boxes of any rectangle, or none.

import type { SudokuDims } from "@puzzle/solver";

export const GAP_CELL = 40;
export const GAP = 16;
export const PITCH = GAP_CELL + GAP;

/** Size of an N x N board, from the first cell's outer edge to the last cell's. */
export const gapBoard = (n: number) => n * GAP_CELL + (n - 1) * GAP;

export const cellX = (col: number) => col * PITCH;
export const cellY = (row: number) => row * PITCH;
export const cellCx = (col: number) => col * PITCH + GAP_CELL / 2;
export const cellCy = (row: number) => row * PITCH + GAP_CELL / 2;

// Dark vs near-white so the box a gap belongs to reads at a glance; the signs (#3a2430)
// stay legible on both. Keep in sync with Android BOX_TINTS / MINI_TINTS.
const BOX_TINTS = ["#c9b8cf", "#f5f2f6"];
const PLATE_MARGIN = GAP / 2;

/** Tinted backing plates for the board's boxes. Plates meet in the middle of the gap
 * between boxes; neighbouring plates differ in tint. A boxless board gets one light
 * plate, so it reads as one board with no groups. */
export function BoxPlates({ dims }: { dims: SudokuDims }) {
  const n = dims.size;
  const board = gapBoard(n);
  if (!dims.boxes) {
    return (
      <g pointerEvents="none">
        <rect
          x={-PLATE_MARGIN}
          y={-PLATE_MARGIN}
          width={board + 2 * PLATE_MARGIN}
          height={board + 2 * PLATE_MARGIN}
          fill={BOX_TINTS[1]}
        />
      </g>
    );
  }
  const { roomWidth: w, roomHeight: h } = dims;
  const across = n / w;
  const down = n / h;
  const plates: JSX.Element[] = [];
  for (let br = 0; br < down; br++) {
    for (let bc = 0; bc < across; bc++) {
      const x = bc === 0 ? -PLATE_MARGIN : cellX(bc * w) - GAP / 2;
      const y = br === 0 ? -PLATE_MARGIN : cellY(br * h) - GAP / 2;
      const x2 = bc === across - 1 ? board + PLATE_MARGIN : cellX(bc * w + w) - GAP / 2;
      const y2 = br === down - 1 ? board + PLATE_MARGIN : cellY(br * h + h) - GAP / 2;
      plates.push(
        <rect
          key={`plate-${br}-${bc}`}
          x={x}
          y={y}
          width={x2 - x}
          height={y2 - y}
          fill={BOX_TINTS[(br + bc) % 2]}
        />
      );
    }
  }
  return <g pointerEvents="none">{plates}</g>;
}

/** Centre of the gap to the right of (row, col). */
export const rightGapCenter = (row: number, col: number) => ({
  x: cellX(col) + GAP_CELL + GAP / 2,
  y: cellCy(row),
});

/** Centre of the gap below (row, col). */
export const downGapCenter = (row: number, col: number) => ({
  x: cellCx(col),
  y: cellY(row) + GAP_CELL + GAP / 2,
});

/**
 * An inequality chevron in a gap. `horizontal` gaps hold < / >, vertical gaps hold
 * ∧ / ∨. `sign` 1 = the first cell (left / upper) is smaller, so the tip faces it;
 * 2 = the first cell is larger. 0 draws nothing.
 */
export function InequalitySign({
  cx,
  cy,
  horizontal,
  sign,
  color = "#3a2430",
}: {
  cx: number;
  cy: number;
  horizontal: boolean;
  sign: number;
  color?: string;
}) {
  if (sign !== 1 && sign !== 2) return null;
  const depth = GAP * 0.28; // half-extent along the gap axis
  const spread = GAP * 0.42; // half-extent across it
  // dir = -1: tip toward the first cell (left / up); +1: toward the second.
  const dir = sign === 1 ? -1 : 1;
  const points = horizontal
    ? [
        [cx - dir * depth, cy - spread],
        [cx + dir * depth, cy],
        [cx - dir * depth, cy + spread],
      ]
    : [
        [cx - spread, cy - dir * depth],
        [cx, cy + dir * depth],
        [cx + spread, cy - dir * depth],
      ];
  return (
    <polyline
      points={points.map((p) => p.join(",")).join(" ")}
      fill="none"
      stroke={color}
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      pointerEvents="none"
    />
  );
}
