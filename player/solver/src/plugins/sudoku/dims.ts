/**
 * Board shape of a sudoku-family canon: an N x N board whose rows and columns each hold
 * 1..N once, plus, when `boxes`, rectangular boxes `room_width` columns by `room_height`
 * rows (both default 3) with N = room_width * room_height: 9x9 for 3x3 boxes, 16x16 for
 * 4x4, 30x30 for 6-wide, 5-tall boxes, 6x6 for 3-wide, 2-tall boxes.
 *
 * A canon with `"boxes": false` has no boxes at all (rows and columns only, as the
 * boxless 6x6 "mini" variants in Japanese variety books); N is then its hints' side.
 * Plain sudoku always has boxes; variants (unequal sudoku, ...) may drop them.
 */
export interface SudokuDims {
  /** Box width and height; both 0 when the board has no boxes. */
  roomWidth: number;
  roomHeight: number;
  /** N: rows, columns, box cell count and the largest digit. */
  size: number;
  /** False on a boxless board: rows and columns only. */
  boxes: boolean;
}

/** The canon fields that decide a board's shape. */
export interface SudokuShapeFields {
  room_width?: number;
  room_height?: number;
  boxes?: boolean;
  hints?: unknown[];
}

/** Largest supported N: candidate sets are bit masks over bits 1..N of a 32-bit int. */
export const MAX_SUDOKU_SIZE = 30;

export function sudokuDims(canon: SudokuShapeFields): SudokuDims {
  if (canon.boxes === false) {
    return { roomWidth: 0, roomHeight: 0, size: canon.hints?.length ?? 9, boxes: false };
  }
  const roomWidth = canon.room_width ?? 3;
  const roomHeight = canon.room_height ?? 3;
  return { roomWidth, roomHeight, size: roomWidth * roomHeight, boxes: true };
}

/** The shape fields to write into a canon for `dims` (none for the default 9x9). */
export function sudokuShapeFields(dims: SudokuDims): { room_width?: number; room_height?: number; boxes?: false } {
  if (!dims.boxes) return { boxes: false };
  if (dims.roomWidth === 3 && dims.roomHeight === 3) return {};
  return { room_width: dims.roomWidth, room_height: dims.roomHeight };
}

/** Boxless dims for an N x N board. */
export function boxlessDims(size: number): SudokuDims {
  return { roomWidth: 0, roomHeight: 0, size, boxes: false };
}

/**
 * Box shapes that tile an N x N board, as [width, height] with both at least 2, wider
 * first (6 -> [3, 2], [2, 3]). Empty for a prime N: such a board can only be boxless.
 */
export function boxShapes(size: number): [number, number][] {
  const shapes: [number, number][] = [];
  for (let w = size - 1; w >= 2; w--) {
    if (size % w === 0 && size / w >= 2) shapes.push([w, size / w]);
  }
  return shapes;
}
