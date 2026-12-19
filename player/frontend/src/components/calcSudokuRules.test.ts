import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CalcSudokuCanon } from "../types/canon";
import { calcHolds, calcSudokuConflicts, calcSudokuFormatProblems, calcSudokuSolved } from "./calcSudokuRules";

const sample = (i: number): CalcSudokuCanon =>
  JSON.parse(readFileSync(join(__dirname, `../../../../docs/calc-sudoku/calc-sudoku-board-${i}.canon.json`), "utf8"));

const SOLUTION_1 = [
  "548136279", "361927458", "279584136", "196375824", "435862791",
  "782491365", "813259647", "654713982", "927648513",
].map((row) => [...row].map(Number));

describe("calcHolds", () => {
  it("checks signs, sums and differences in either order", () => {
    expect(calcHolds(1, 0, 2, 5)).toBe(true);
    expect(calcHolds(2, 0, 2, 5)).toBe(false);
    expect(calcHolds(0, 11, 5, 6)).toBe(true);
    expect(calcHolds(0, 11, 5, 7)).toBe(false);
    expect(calcHolds(0, -3, 5, 8)).toBe(true);
    expect(calcHolds(0, -3, 9, 6)).toBe(true);
    expect(calcHolds(0, -3, 9, 5)).toBe(false);
    expect(calcHolds(0, 11, 0, 7)).toBe(true);
  });
});

describe("calc sudoku rules", () => {
  it("accepts the solved sample", () => {
    const canon = sample(1);
    expect(calcSudokuSolved(SOLUTION_1, canon)).toBe(true);
    expect(calcSudokuFormatProblems(canon)).toEqual([]);
    expect(calcSudokuFormatProblems(sample(2))).toEqual([]);
  });

  it("flags a broken sum and the cells on either side", () => {
    const canon = sample(1);
    const grid = SOLUTION_1.map((row) => [...row]);
    // R1C8-C9 holds 16 (7 + 9); swap in 8 + 9.
    grid[0][7] = 8;
    const { cells, gaps } = calcSudokuConflicts(grid, canon);
    expect(gaps.has("r:0,7")).toBe(true);
    expect(cells.has("7,0")).toBe(true);
    expect(cells.has("8,0")).toBe(true);
    expect(calcSudokuSolved(grid, canon)).toBe(false);
  });

  it("lists numbers out of range and gaps with both clues", () => {
    const canon = sample(1);
    canon.right[0][7] = 2;
    canon.down_num![0][0] = 18;
    canon.down_num![1][0] = -9;
    expect(calcSudokuFormatProblems(canon).map((p) => p.text)).toEqual([
      "R1C8-C9: holds both a sign and a number",
      "R1-R2C1: the sum 18 can't be two different digits 1-9 (3-17)",
      "R2-R3C1: the difference -9 is too big for digits 1-9 (-1 to -8)",
    ]);
  });
});
