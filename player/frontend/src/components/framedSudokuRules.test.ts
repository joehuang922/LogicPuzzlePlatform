import { describe, it, expect } from "vitest";
import sample from "../../../../docs/framed-sudoku/framed-sudoku-board-1.canon.json";
import solution from "../../../../docs/framed-sudoku/framed-sudoku-board-1.solution.json";
import { FramedSudokuCanon } from "../types/canon";
import {
  brokenCages,
  emptyFramedCanon,
  framedCageList,
  framedSudokuFormatProblems,
  framedSudokuWarnings,
} from "./framedSudokuRules";

const clone = (): FramedSudokuCanon => JSON.parse(JSON.stringify(sample));

describe("framed sudoku rules", () => {
  it("the sample has no format problems or warnings", () => {
    expect(framedSudokuFormatProblems(clone())).toEqual([]);
    expect(framedSudokuWarnings(clone())).toEqual([]);
  });

  it("lists the cages with their sums and heads", () => {
    const cages = framedCageList(clone());
    expect(cages).toHaveLength(36);
    expect(cages[0]).toEqual({ cells: ["0,0", "1,0"], sum: 12, head: "0,0" });
    // The 9-cage (2,1),(3,0),(3,1): its head is (row 2, col 1).
    const nine = cages.find((c) => c.cells.includes("0,3"))!;
    expect(nine.head).toBe("1,2");
    expect(nine.sum).toBe(9);
  });

  it("the solution breaks no cage; a wrong full cage or an overshoot does", () => {
    const cages = framedCageList(clone());
    expect(brokenCages(cages, solution.hints).heads.size).toBe(0);
    const grid = solution.hints.map((row) => row.slice());
    grid[0][1] = 5; // 8 + 5 != 12
    expect(brokenCages(cages, grid).heads).toEqual(new Set(["0,0"]));
    const partial = clone().hints.map((row) => row.slice());
    partial[1][4] = 9; // the 12-cage (1,3),(1,4): 9 + 1 empty <= 12, fine
    expect(brokenCages(cages, partial).heads.has("3,1")).toBe(false);
    partial[1][3] = 9; // 18 > 12
    expect(brokenCages(cages, partial).heads.has("3,1")).toBe(true);
  });

  it("flags a dangling wall, a cage without a sum, two sums and a sum off the head", () => {
    const dangling = clone();
    dangling.sums = emptyFramedCanon().sums;
    dangling.sums[0][0] = 405;
    dangling.edges = { h: emptyFramedCanon().edges.h.map((r) => r.map(() => 0)), v: emptyFramedCanon().edges.v.map((r) => r.map(() => 0)) };
    dangling.edges.v[0][0] = 1;
    expect(framedSudokuFormatProblems(dangling).map((p) => p.message).join()).toMatch(/doesn't close off/);

    const noSum = clone();
    noSum.sums[0][0] = 0;
    expect(framedSudokuFormatProblems(noSum).map((p) => p.message)).toEqual(["A cage has no sum"]);

    const two = clone();
    two.sums[0][1] = 4;
    expect(framedSudokuFormatProblems(two).map((p) => p.message)).toEqual(["A cage has more than one sum"]);

    const moved = clone();
    moved.sums[0][0] = 0;
    moved.sums[0][1] = 12;
    const problems = framedSudokuFormatProblems(moved);
    expect(problems.map((p) => p.message)).toEqual(["A cage's sum must sit on its first cell (top row, leftmost)"]);
    expect(problems[0].cells).toEqual(["1,0", "0,0"]);
  });

  it("warns about an unreachable sum and givens that break a cage", () => {
    const canon = clone();
    canon.sums[0][0] = 30; // a 2-cell cage can't reach 30; the given 8 can't break it
    expect(framedSudokuWarnings(canon).map((w) => w.message)).toEqual([
      "A sum its cage can't reach (check the sum or the cage)",
      `The sums add up to ${405 - sample.sums[0][0] + 30}, not 405 (check each sum)`,
    ]);
    const over = clone();
    over.sums[0][0] = 5; // given 8 already over
    expect(framedSudokuWarnings(over).map((w) => w.message)).toContain("Givens break their cage's sum");
  });

  it("warns when the sums of a fully summed board miss 405", () => {
    const misread = clone();
    misread.sums[0][0] -= 1; // a clipped digit, say
    expect(framedSudokuWarnings(misread).map((w) => w.message)).toEqual([
      "The sums add up to 404, not 405 (check each sum)",
    ]);
    const partly = clone();
    partly.sums[0][0] = 0; // a cage without a sum is a format problem, not this warning
    expect(framedSudokuWarnings(partly).map((w) => w.message)).toEqual([]);
  });

  it("the empty board is one sumless cage per cell", () => {
    const empty = emptyFramedCanon();
    expect(framedCageList(empty)).toHaveLength(81);
    expect(framedSudokuFormatProblems(empty).map((p) => p.message)).toEqual(["A cage has no sum"]);
  });
});
