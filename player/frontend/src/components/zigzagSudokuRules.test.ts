import { describe, it, expect } from "vitest";
import sample from "../../../../docs/zigzag-sudoku/zigzag-sudoku-board-1.canon.json";
import { ZigzagSudokuCanon } from "../types/canon";
import { zigzagDims, zigzagRepeatedGivens, zigzagSudokuFormatProblems } from "./zigzagSudokuRules";
import { conflictCells, peerMap } from "./sudokuRules";

const clone = (): ZigzagSudokuCanon => JSON.parse(JSON.stringify(sample));

describe("zigzag sudoku rules", () => {
  it("the sample has no format problems or repeated givens", () => {
    expect(zigzagSudokuFormatProblems(clone())).toEqual([]);
    expect(zigzagRepeatedGivens(clone()).size).toBe(0);
  });

  it("flags a wall that doesn't close a room", () => {
    const canon = clone();
    canon.edges.h[0][0] = 1; // (0,0) and (1,0) stay joined through (0,1)
    const problems = zigzagSudokuFormatProblems(canon);
    expect(problems.map((p) => p.message).join()).toMatch(/close off/);
    expect(problems[0].cells).toContain("0,0");
  });

  it("flags rooms that aren't nine of nine", () => {
    const canon = clone();
    canon.edges.v[0][2] = 0; // merges the top-left and top-middle rooms
    const problems = zigzagSudokuFormatProblems(canon);
    expect(problems.some((p) => /9 rooms of 9 cells/.test(p.message))).toBe(true);
  });

  it("uses the rooms for peers and conflicts", () => {
    const dims = zigzagDims(clone().edges);
    // (row 3, col 0) is in the top-left room with (row 0, col 0), not in box 4.
    const peers = peerMap(dims).get("0,3")!;
    expect(peers.has("2,2")).toBe(true);
    expect(peers.has("1,4")).toBe(false);
    const grid = Array.from({ length: 9 }, () => Array(9).fill(0));
    grid[3][0] = 5;
    grid[2][2] = 5;
    expect(conflictCells(dims, grid)).toEqual(new Set(["0,3", "2,2"]));
  });
});
