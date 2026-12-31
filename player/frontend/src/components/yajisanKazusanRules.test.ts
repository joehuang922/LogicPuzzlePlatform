import { describe, it, expect } from "vitest";
import { YajisanKazusanCanon } from "../types/canon";
import p1 from "../../../../docs/yajisan-kazusan/board-yajisan-kazusan-1.canon.json";
import p1Solution from "../../../../docs/yajisan-kazusan/board-yajisan-kazusan-1.solution.json";
import p2 from "../../../../docs/yajisan-kazusan/board-yajisan-kazusan-2.canon.json";
import p2Solution from "../../../../docs/yajisan-kazusan/board-yajisan-kazusan-2.solution.json";
import p3 from "../../../../docs/yajisan-kazusan/board-yajisan-kazusan-3.canon.json";
import p3Solution from "../../../../docs/yajisan-kazusan/board-yajisan-kazusan-3.solution.json";
import {
  DOT,
  Dir,
  SHADED,
  brokenCells,
  fromValues,
  toValues,
  validateYajisanKazusan,
  yajisanKazusanFormatProblems,
  yajisanKazusanProgress,
  yajisanKazusanWarnings,
} from "./yajisanKazusanRules";

const samples = [
  [p1, p1Solution.states],
  [p2, p2Solution.states],
  [p3, p3Solution.states],
] as [YajisanKazusanCanon, number[][]][];
/** A solution with every unshaded cell dotted. */
const dotted = (g: number[][]) => g.map((row) => row.map((v) => (v === SHADED ? SHADED : DOT)));
const clue = (num: number, dir: Dir) => ({ num, dir });
const broken = (canon: YajisanKazusanCanon, values: Record<string, number>) =>
  [...brokenCells(canon, fromValues(canon, values))].sort();

describe("yajisan-kazusan rules", () => {
  it("accepts every sample's solution, with or without dots", () => {
    for (const [canon, sol] of samples) {
      for (const states of [sol, dotted(sol)]) {
        expect(validateYajisanKazusan(canon, states)).toBe(true);
        expect(brokenCells(canon, states).size).toBe(0);
        expect(fromValues(canon, toValues(states))).toEqual(states);
      }
    }
  });

  it("rejects a solution with any one cell flipped", () => {
    for (const [canon, sol] of samples) {
      sol.forEach((row, r) =>
        row.forEach((v, c) => {
          const next = sol.map((line) => [...line]);
          next[r][c] = v === SHADED ? 0 : SHADED;
          expect(validateYajisanKazusan(canon, next)).toBe(false);
        })
      );
    }
  });

  it("ignores the clue of a shaded cell, true or false", () => {
    const canon = (num: number): YajisanKazusanCanon => ({ cells: [[clue(num, "right"), null, null], [null, null, null]] });
    expect(validateYajisanKazusan(canon(1), [[0, 0, 1], [0, 0, 0]])).toBe(true);
    expect(validateYajisanKazusan(canon(2), [[0, 0, 1], [0, 0, 0]])).toBe(false);
    expect(validateYajisanKazusan(canon(2), [[1, 0, 1], [0, 0, 0]])).toBe(true);
    expect(validateYajisanKazusan(canon(1), [[1, 0, 1], [0, 0, 0]])).toBe(true);
  });

  it("counts to the edge in each arrow's direction", () => {
    const states = [[0, 1, 0, 0], [0, 0, 0, 1], [0, 1, 0, 0], [0, 0, 0, 1]];
    const at = (num: number, dir: Dir) => {
      const cells: YajisanKazusanCanon["cells"] = states.map((row) => row.map(() => null));
      cells[1][1] = clue(num, dir);
      return validateYajisanKazusan({ cells }, states);
    };
    for (const [dir, n] of [["up", 1], ["down", 1], ["left", 0], ["right", 1]] as [Dir, number][]) {
      expect([0, 1, 2].filter((num) => at(num, dir))).toEqual([n]);
    }
  });

  it("wants shaded cells apart and unshaded cells connected", () => {
    const canon = { cells: [[null, null, null, null]] };
    expect(validateYajisanKazusan(canon, [[0, 0, 1, 1]])).toBe(false);
    expect(validateYajisanKazusan(canon, [[0, 0, 1, 0]])).toBe(false);
    expect(validateYajisanKazusan(canon, [[0, 0, 0, 1]])).toBe(true);
  });

  it("marks what the decided cells break", () => {
    const empty: YajisanKazusanCanon = { cells: [[null, null, null], [null, null, null], [null, null, null]] };
    expect(broken(empty, { "0,0": 1, "1,0": 1 })).toEqual(["0,0", "0,1"]); // touching
    expect(broken(empty, { "1,0": 1, "0,1": 1 })).toEqual(["0,0"]); // corner cut off
    const zero: YajisanKazusanCanon = { cells: [[clue(0, "right"), null, null], [null, null, null]] };
    expect(broken(zero, { "2,0": 1 })).toEqual([]); // wrong, but it could still be shaded
    expect(broken(zero, { "2,0": 1, "0,0": 2 })).toEqual(["0,0"]); // dotted: too many
    expect(broken(zero, { "2,0": 1, "0,1": 1 })).toEqual(["0,0"]); // a shaded neighbour: too many
    expect(broken(zero, { "2,0": 1, "0,0": 1 })).toEqual([]); // shaded: void
    const two: YajisanKazusanCanon = { cells: [[clue(2, "right"), null, null], [null, null, null]] };
    expect(broken(two, { "0,0": 2 })).toEqual([]);
    expect(broken(two, { "0,0": 2, "1,0": 2 })).toEqual(["0,0"]); // one cell left for two
    expect(broken(two, { "1,0": 2 })).toEqual([]);
  });

  it("counts progress over all cells", () => {
    expect(yajisanKazusanProgress([[0, 0], [0, 0]])).toBe(0);
    expect(yajisanKazusanProgress([[1, 0], [2, 2]])).toBe(75);
    expect(yajisanKazusanProgress(dotted(p1Solution.states))).toBe(100);
  });

  it("lists format problems and misread warnings", () => {
    for (const [canon] of samples) {
      expect(yajisanKazusanFormatProblems(canon)).toEqual([]);
      expect(yajisanKazusanWarnings(canon)).toEqual([]);
    }
    expect(yajisanKazusanFormatProblems({ cells: [[null, null], [null]] }).map((p) => p.message)).toEqual(["Row 2 has 1 cells, not 2"]);
    const warned = (cells: YajisanKazusanCanon["cells"]) => yajisanKazusanWarnings({ cells }).map((p) => p.message);
    expect(warned([[null, null]])).toEqual(["No clues"]);
    expect(warned([[clue(1, "up"), null], [clue(2, "right"), clue(1, "left")]])).toEqual([
      "R1C1: 1↑ points off the board",
      "R2C1: 2→ is too big for any line of the board",
    ]);
    // Too big for its line only: a clue that is false on purpose.
    expect(warned([[null, clue(2, "right"), null]])).toEqual([]);
  });
});
