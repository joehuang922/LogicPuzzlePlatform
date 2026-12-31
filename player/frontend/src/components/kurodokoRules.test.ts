import { describe, it, expect } from "vitest";
import { KurodokoCanon } from "../types/canon";
import p1 from "../../../../docs/kurodoko/board-kurodoko-1.canon.json";
import p1Solution from "../../../../docs/kurodoko/board-kurodoko-1.solution.json";
import p3 from "../../../../docs/kurodoko/board-kurodoko-3.canon.json";
import p3Solution from "../../../../docs/kurodoko/board-kurodoko-3.solution.json";
import p6 from "../../../../docs/kurodoko/board-kurodoko-6.canon.json";
import p6Solution from "../../../../docs/kurodoko/board-kurodoko-6.solution.json";
import {
  DOT,
  SHADED,
  brokenCells,
  fromValues,
  isClue,
  kurodokoFormatProblems,
  kurodokoProgress,
  kurodokoWarnings,
  toValues,
  validateKurodoko,
} from "./kurodokoRules";

const samples: [KurodokoCanon, number[][]][] = [
  [p1, p1Solution.states],
  [p3, p3Solution.states],
  [p6, p6Solution.states],
];
/** A solution with every unshaded cell dotted. */
const dotted = (g: number[][]) => g.map((row) => row.map((v) => (v === SHADED ? SHADED : DOT)));
const broken = (cells: number[][], values: Record<string, number>) =>
  [...brokenCells({ cells }, fromValues({ cells }, values))].sort();

describe("kurodoko rules", () => {
  it("accepts every sample's solution, with or without dots", () => {
    for (const [canon, sol] of samples) {
      expect(validateKurodoko(canon, sol)).toBe(true);
      expect(validateKurodoko(canon, dotted(sol))).toBe(true);
      expect(brokenCells(canon, dotted(sol)).size).toBe(0);
      expect(brokenCells(canon, sol).size).toBe(0);
    }
  });

  it("rejects a solution with any one cell flipped", () => {
    for (const [canon, sol] of samples) {
      sol.forEach((row, r) =>
        row.forEach((v, c) => {
          if (isClue(canon, r, c)) return;
          const next = sol.map((line) => [...line]);
          next[r][c] = v === SHADED ? 0 : SHADED;
          expect(validateKurodoko(canon, next)).toBe(false);
        })
      );
    }
  });

  it("wants shaded cells apart and unshaded cells connected", () => {
    expect(validateKurodoko({ cells: [[2, 0, 0, 0]] }, [[0, 0, 1, 1]])).toBe(false);
    expect(validateKurodoko({ cells: [[2, 0, 0, 0]] }, [[0, 0, 1, 0]])).toBe(false);
    expect(validateKurodoko({ cells: [[3, 0, 0, 0]] }, [[0, 0, 0, 1]])).toBe(true);
  });

  it("keeps values off clue cells", () => {
    const canon = { cells: [[2, 0], [0, 0]] };
    const states = fromValues(canon, { "0,0": 1, "1,0": 1, "0,1": 2, "5,5": 1 });
    expect(states).toEqual([[0, 1], [2, 0]]);
    expect(toValues(canon, states)).toEqual({ "1,0": 1, "0,1": 2 });
  });

  it("marks what the decided cells break", () => {
    const open = [[0, 0, 0], [0, 3, 0], [0, 0, 0]];
    expect(broken(open, {})).toEqual([]);
    expect(broken(open, { "0,0": 1, "1,0": 1 })).toEqual(["0,0", "0,1"]); // touching
    expect(broken(open, { "1,0": 1, "0,1": 1 })).toEqual(["0,0"]); // corner cut off; the 3 still sees 3
    expect(broken(open, { "1,0": 2, "0,1": 2 })).toEqual([]);
    expect(broken(open, { "1,0": 2, "0,1": 2, "2,1": 2 })).toEqual(["1,1"]); // sees 4 already
    expect(broken([[0, 0, 0], [0, 4, 0], [0, 0, 0]], { "1,0": 1, "1,2": 1 })).toEqual(["1,1"]); // 3 at most
    // Another clue in line is surely unshaded.
    expect(broken([[2, 5, 0]], { "2,0": 2 })).toEqual(["0,0", "0,1"]);
  });

  it("counts progress over the cells without a number", () => {
    const canon = { cells: [[2, 0], [0, 0]] };
    expect(kurodokoProgress(canon, [[0, 0], [0, 0]])).toBe(0);
    expect(kurodokoProgress(canon, [[1, 1], [2, 0]])).toBeCloseTo(200 / 3);
  });

  it("lists format problems and misread warnings", () => {
    for (const [canon] of samples) {
      expect(kurodokoFormatProblems(canon)).toEqual([]);
      expect(kurodokoWarnings(canon)).toEqual([]);
    }
    expect(kurodokoFormatProblems({ cells: [[2, 0], [0]] }).map((p) => p.message)).toEqual(["Row 2 has 1 cells, not 2"]);
    expect(kurodokoFormatProblems({ cells: [[-1, 0]] })).toHaveLength(1);
    expect(kurodokoWarnings({ cells: [[0, 0]] }).map((p) => p.message)).toEqual(["No clues"]);
    expect(kurodokoWarnings({ cells: [[1, 0], [0, 4]] }).map((p) => [p.r, p.c])).toEqual([[0, 0], [1, 1]]);
    expect(kurodokoWarnings({ cells: [[3, 0], [0, 0]] })).toEqual([]);
  });
});
