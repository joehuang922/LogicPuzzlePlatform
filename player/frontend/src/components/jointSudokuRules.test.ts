import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { jointHolds, jointSudokuConflicts, jointSudokuSolved } from "./jointSudokuRules";
import { JointSudokuCanon } from "../types/canon";

const sample = (i: number): JointSudokuCanon =>
  JSON.parse(readFileSync(join(__dirname, `../../../../docs/joint-sudoku/joint-sudoku-board-${i}.canon.json`), "utf8"));

const ANSWER_1 = [
  [2, 5, 3, 7, 4, 6, 1],
  [4, 3, 7, 6, 1, 5, 2],
  [5, 1, 2, 4, 7, 3, 6],
  [1, 7, 6, 3, 5, 2, 4],
  [3, 2, 4, 1, 6, 7, 5],
  [7, 6, 1, 5, 2, 4, 3],
  [6, 4, 5, 2, 3, 1, 7],
];

describe("jointHolds", () => {
  it("joined pairs differ by one, unjoined pairs don't; empty never breaks", () => {
    expect(jointHolds(1, 3, 4)).toBe(true);
    expect(jointHolds(1, 3, 5)).toBe(false);
    expect(jointHolds(0, 3, 4)).toBe(false);
    expect(jointHolds(0, 3, 5)).toBe(true);
    expect(jointHolds(1, 0, 5)).toBe(true);
  });
});

describe("jointSudokuConflicts", () => {
  it("accepts the solved sample", () => {
    expect(jointSudokuSolved(ANSWER_1, sample(1))).toBe(true);
  });

  it("an empty board has no conflicts and is not solved", () => {
    const grid = sample(1).hints;
    const { cells, gaps } = jointSudokuConflicts(grid, sample(1));
    expect(cells.size).toBe(0);
    expect(gaps.size).toBe(0);
    expect(jointSudokuSolved(grid, sample(1))).toBe(false);
  });

  it("flags a broken joint and a consecutive unjoined pair", () => {
    const grid = sample(1).hints.map((row) => row.slice());
    grid[1][0] = 5; // joined to the given 3 at (1,1): not consecutive
    grid[0][1] = 1; // unjoined beside the given 2 at (0,0)
    const { cells, gaps } = jointSudokuConflicts(grid, sample(1));
    expect(gaps).toContain("r:1,0");
    expect(gaps).toContain("r:0,0");
    expect(cells).toContain("0,1");
    expect(cells).toContain("1,0");
  });

  it("flags repeats in a row or column", () => {
    const grid = ANSWER_1.map((row) => row.slice());
    grid[0][1] = 2;
    const { cells } = jointSudokuConflicts(grid, sample(1));
    expect(cells).toContain("0,0");
    expect(cells).toContain("1,0");
  });
});
