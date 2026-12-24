import { describe, it, expect } from "vitest";
import board1 from "../../../../docs/arrow-sudoku/arrow-sudoku-board-1.canon.json";
import board2 from "../../../../docs/arrow-sudoku/arrow-sudoku-board-2.canon.json";
import board3 from "../../../../docs/arrow-sudoku/arrow-sudoku-board-3.canon.json";
import solution1 from "../../../../docs/arrow-sudoku/arrow-sudoku-board-1.solution.json";
import {
  arrowCellAt,
  arrowSudokuFormatProblems,
  arrowSudokuWarnings,
  brokenArrows,
  emptyArrowCanon,
  extendArrow,
  leastArrowSum,
} from "./arrowSudokuRules";

const grid = (cells: [number, number, number][]) => {
  const g = emptyArrowCanon().hints;
  for (const [r, c, v] of cells) g[r][c] = v;
  return g;
};
const arrow = [[0, 0], [0, 1], [0, 2]];

describe("brokenArrows", () => {
  it("accepts the solved sample", () => {
    expect(brokenArrows(board1.arrows, solution1.hints).arrows.size).toBe(0);
  });

  it("flags a full arrow that misses its circle, over or under", () => {
    expect(brokenArrows([arrow], grid([[0, 0, 5], [0, 1, 2], [0, 2, 3]])).arrows.size).toBe(0);
    const under = brokenArrows([arrow], grid([[0, 0, 6], [0, 1, 2], [0, 2, 3]]));
    expect([...under.arrows]).toEqual([0]);
    expect([...under.cells].sort()).toEqual(["0,0", "1,0", "2,0"]);
    expect(brokenArrows([arrow], grid([[0, 0, 4], [0, 1, 2], [0, 2, 3]])).arrows.size).toBe(1);
  });

  it("flags a part-filled arrow only once it can't fit", () => {
    expect(brokenArrows([arrow], grid([[0, 0, 5], [0, 1, 4]])).arrows.size).toBe(0);
    expect([...brokenArrows([arrow], grid([[0, 0, 5], [0, 1, 5]])).cells].sort()).toEqual(["0,0", "1,0"]);
  });

  it("holds an empty circle to 9", () => {
    expect(brokenArrows([arrow], grid([[0, 1, 4], [0, 2, 5]])).arrows.size).toBe(0);
    expect(brokenArrows([arrow], grid([[0, 1, 5], [0, 2, 6]])).arrows.size).toBe(1);
    expect(brokenArrows([arrow], grid([[0, 1, 9]])).arrows.size).toBe(1);
  });
});

describe("arrow sudoku editor checks", () => {
  it("finds nothing wrong with the samples", () => {
    for (const board of [board1, board2, board3]) {
      expect(arrowSudokuFormatProblems(board)).toEqual([]);
      expect(arrowSudokuWarnings(board)).toEqual([]);
    }
  });

  it("lists each format problem", () => {
    const messages = (...arrows: number[][][]) =>
      arrowSudokuFormatProblems({ ...emptyArrowCanon(), arrows }).map((p) => p.message);
    expect(messages([[0, 0]])).toEqual(["An arrow needs a circle and at least one more cell"]);
    expect(messages([[8, 8], [9, 8]])).toEqual(["An arrow leaves the board"]);
    expect(messages([[0, 0], [0, 2]])).toEqual(["An arrow jumps between cells that aren't neighbours"]);
    expect(messages([[0, 0], [0, 1]], [[1, 1], [0, 1]])).toEqual(["A cell is used twice by arrows"]);
    expect(messages([[0, 0], [1, 1]], [[0, 1], [1, 0]])).toEqual([]);
  });

  it("warns about misreads", () => {
    const warn = (hints: number[][], arrows: number[][][]) => arrowSudokuWarnings({ hints, arrows }).map((w) => w.message);
    expect(warn(emptyArrowCanon().hints, [])).toEqual(["No arrows", "No givens"]);
    expect(warn(grid([[0, 0, 1], [0, 8, 1]]), [[[4, 4], [4, 5]]])).toEqual(["Givens repeat in a row, column or box"]);
    expect(warn(grid([[0, 0, 1]]), [arrow])).toEqual(["Givens break an arrow's sum"]);
    expect(warn(grid([[8, 8, 1]]), [[[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]]])).toEqual([
      "An arrow's digits can't add up to 9 or less",
    ]);
  });

  it("knows an arrow's least sum", () => {
    expect(leastArrowSum(arrow)).toBe(3);
    expect(leastArrowSum([[1, 1], [2, 2], [3, 3]])).toBe(2); // no shared unit: 1 + 1
  });
});

describe("drawing an arrow", () => {
  it("only reaches a cell near its centre", () => {
    expect(arrowCellAt(3.5, 2.6)).toEqual([2, 3]);
    expect(arrowCellAt(3.05, 2.05)).toBeNull();
    expect(arrowCellAt(-0.5, 2)).toBeNull();
  });

  it("steps diagonally, steps back, and ignores jumps and repeats", () => {
    const one = [[0, 0]];
    const two = extendArrow(one, [1, 1]);
    expect(two).toEqual([[0, 0], [1, 1]]);
    expect(extendArrow(two, [0, 0])).toEqual(one);
    expect(extendArrow(two, [3, 3])).toEqual(two);
    const three = extendArrow(two, [0, 1]);
    expect(extendArrow(three, [0, 0])).toEqual(three);
  });
});
