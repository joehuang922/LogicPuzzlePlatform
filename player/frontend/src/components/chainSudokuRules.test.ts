import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ChainSudokuCanon } from "../types/canon";
import { GAP, GAP_CELL, PITCH } from "./gapGrid";
import {
  chainBoardHit,
  chainRepeatedGivens,
  chainSizes,
  chainSudokuConflicts,
  chainSudokuFormatProblems,
} from "./chainSudokuRules";

const SAMPLE = fileURLToPath(new URL("../../../../docs/chain-sudoku/chain-sudoku-board-1.canon.json", import.meta.url));
const sample = (): ChainSudokuCanon => JSON.parse(readFileSync(SAMPLE, "utf8"));

const ANSWER = [
  [1, 5, 2, 3, 6, 4],
  [4, 6, 3, 5, 2, 1],
  [5, 1, 4, 6, 3, 2],
  [2, 4, 6, 1, 5, 3],
  [6, 3, 1, 2, 4, 5],
  [3, 2, 5, 4, 1, 6],
];

describe("chain sudoku rules", () => {
  it("the sample has no format problems and six chains of six", () => {
    const canon = sample();
    expect(chainSudokuFormatProblems(canon)).toEqual([]);
    expect(chainSizes(canon).flat().every((s) => s === 6)).toBe(true);
    expect(chainRepeatedGivens(canon).size).toBe(0);
  });

  it("the answer has no conflicts", () => {
    expect(chainSudokuConflicts(ANSWER, sample()).size).toBe(0);
  });

  it("flags a digit repeated only in a chain", () => {
    const canon = sample();
    // Swap two digits within row 0 so rows still hold 1-6; a chain now repeats.
    const grid = ANSWER.map((row) => [...row]);
    [grid[0][0], grid[0][1]] = [grid[0][1], grid[0][0]];
    [grid[1][0], grid[1][1]] = [grid[1][1], grid[1][0]];
    const conflicts = chainSudokuConflicts(grid, canon);
    expect(conflicts.size).toBeGreaterThan(0);
  });

  it("a removed link leaves wrong-size chains and a loose cell or two", () => {
    const canon = sample();
    canon.links.h[1][1] = 0;
    const problems = chainSudokuFormatProblems(canon);
    expect(problems.length).toBeGreaterThan(0);
    expect(chainSizes(canon).flat().some((s) => s !== 6)).toBe(true);
  });

  it("hits squares, side gaps and the nearer diagonal of a corner gap", () => {
    const n = 6;
    expect(chainBoardHit(5, 5, n)).toEqual({ kind: "cell", row: 0, col: 0 });
    expect(chainBoardHit(GAP_CELL + GAP / 2, GAP_CELL / 2, n)).toEqual({ kind: "link", dir: "h", r: 0, c: 0 });
    expect(chainBoardHit(PITCH + GAP_CELL / 2, GAP_CELL + 2, n)).toEqual({ kind: "link", dir: "v", r: 0, c: 1 });
    const cx = GAP_CELL + GAP / 2;
    expect(chainBoardHit(cx - 3, cx - 3, n)).toEqual({ kind: "link", dir: "dr", r: 0, c: 0 });
    expect(chainBoardHit(cx + 3, cx - 3, n)).toEqual({ kind: "link", dir: "dl", r: 0, c: 0 });
    // The last column has no gap to its right.
    expect(chainBoardHit(5 * PITCH + GAP_CELL + 2, 5, n)).toBeNull();
  });
});
