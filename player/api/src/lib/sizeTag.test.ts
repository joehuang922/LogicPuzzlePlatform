import { describe, expect, it } from "vitest";
import { COMBO_SUDOKU, countSizes, NONOGRAM, SUDOKU } from "./sizeTag";

const row = (
  puzzleType: number, n: number, width: number | null, height: number | null,
  subboards: number | null = null, hintRows: number | null = null
) => ({ puzzleType, n, width, height, subboards, hintRows });

describe("countSizes", () => {
  it("adds up the puzzles behind each BIG and GIANT row", () => {
    expect(countSizes([
      row(SUDOKU, 100, 9, 9),
      row(SUDOKU, 4, 16, 16),
      row(SUDOKU, 1, null, null, null, 25),
      row(COMBO_SUDOKU, 2, 60, 60, 12),
      row(NONOGRAM, 3, 60, 90),
      row(3, 5, 25, 40),
    ])).toEqual({ big: 11, giant: 4 });
  });

  it("is zero for no puzzles", () => {
    expect(countSizes([])).toEqual({ big: 0, giant: 0 });
  });
});
