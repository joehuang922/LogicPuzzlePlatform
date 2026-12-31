import { describe, it, expect } from "vitest";
import { SukoroCanon } from "../types/canon";
import p1 from "../../../../docs/sukoro/board-sukoro-1.canon.json";
import p1Solution from "../../../../docs/sukoro/board-sukoro-1.solution.json";
import p2 from "../../../../docs/sukoro/board-sukoro-2.canon.json";
import p2Solution from "../../../../docs/sukoro/board-sukoro-2.solution.json";
import p3 from "../../../../docs/sukoro/board-sukoro-3.canon.json";
import p3Solution from "../../../../docs/sukoro/board-sukoro-3.solution.json";
import {
  CIRCLE,
  CROSS,
  brokenCells,
  cleanValues,
  fromAnswer,
  sukoroFormatProblems,
  sukoroProgress,
  sukoroWarnings,
  toAnswer,
  validateSukoro,
} from "./sukoroRules";

const samples: [SukoroCanon, Record<string, number>][] = [
  [p1, fromAnswer(p1, p1Solution)],
  [p2, fromAnswer(p2, p2Solution)],
  [p3, fromAnswer(p3, p3Solution)],
];
/** A solution with every empty cell crossed. */
const crossed = (canon: SukoroCanon, values: Record<string, number>) => {
  const out = { ...values };
  canon.cells.forEach((row, r) => row.forEach((v, c) => { if (v === 0) out[`${c},${r}`] ??= CROSS; }));
  return out;
};
const broken = (cells: number[][], values: Record<string, number>) => [...brokenCells({ cells }, values)].sort();
const X = CROSS;
const O = CIRCLE;

describe("sukoro rules", () => {
  it("accepts every sample's solution, whatever the marks", () => {
    for (const [canon, values] of samples) {
      const full = crossed(canon, values);
      for (const v of [values, full]) {
        expect(validateSukoro(canon, v)).toBe(true);
        expect(brokenCells(canon, v).size).toBe(0);
      }
      // A circle left on an empty cell doesn't hold up completion.
      const empty = Object.keys(full).find((k) => full[k] === X)!;
      expect(validateSukoro(canon, { ...values, [empty]: O })).toBe(true);
    }
  });

  it("rejects a solution with any one cell changed", () => {
    for (const [canon, values] of samples) {
      const full = crossed(canon, values);
      for (const [key, was] of Object.entries(full)) {
        for (let v = 1; v <= CROSS; v++) {
          if (v === was || (v === O && was === X)) continue;
          expect(validateSukoro(canon, { ...full, [key]: v })).toBe(false);
        }
      }
    }
  });

  it("wants one connected group, and at least one number", () => {
    expect(validateSukoro({ cells: [[1, 0, 0]] }, { "1,0": 2, "2,0": 1 })).toBe(true);
    expect(validateSukoro({ cells: [[0, 0, 0]] }, {})).toBe(false);
    // Two groups of 1-2-1, each right on its own.
    expect(validateSukoro({ cells: [[1, 2, 1], [0, 0, 0], [1, 2, 1]] }, {})).toBe(false);
  });

  it("keeps values off givens and round-trips the answer", () => {
    const canon = { cells: [[2, 0, 0], [0, 0, 0]] };
    const values = { "0,0": 1, "1,0": 3, "2,0": O, "0,1": X, "9,9": 1, "1,1": 7 };
    expect(cleanValues(canon, values)).toEqual({ "1,0": 3, "2,0": O, "0,1": X });
    const answer = toAnswer(canon, values);
    expect(answer).toEqual({ numbers: [[2, 3, 0], [0, 0, 0]], marks: [[0, 0, 1], [2, 0, 0]] });
    expect(fromAnswer(canon, answer)).toEqual({ "1,0": 3, "2,0": O, "0,1": X });
    expect(fromAnswer(canon, { numbers: answer.numbers })).toEqual({ "1,0": 3 });
    expect(fromAnswer(canon, undefined)).toEqual({});
  });

  it("marks only what is already wrong", () => {
    const open = [[0, 0, 0], [0, 2, 0], [0, 0, 0]];
    expect(broken(open, {})).toEqual([]);
    expect(broken(open, { "1,0": 2 })).toEqual(["0,1", "1,1"]); // equal neighbours
    expect(broken(open, { "1,0": O, "0,1": O })).toEqual([]);
    expect(broken(open, { "1,0": O, "0,1": O, "2,1": O })).toEqual(["1,1"]); // too many
    expect(broken(open, { "1,0": X, "0,1": X })).toEqual([]);
    expect(broken(open, { "1,0": X, "0,1": X, "2,1": X })).toEqual(["1,1"]); // too few left
    expect(broken([[4, 0], [0, 0]], {})).toEqual(["0,0"]); // a corner has two neighbours
    // The lone circle is cut off; an empty pocket with nothing in it isn't an error.
    expect(broken([[1, 0, 0, 0]], { "1,0": 2, "2,0": X, "3,0": O })).toEqual(["0,1", "0,3"]);
    expect(broken([[1, 0, 0, 0]], { "1,0": O, "2,0": X })).toEqual([]);
  });

  it("counts numbers and crosses as progress, not circles", () => {
    const canon = { cells: [[2, 0, 0], [0, 0, 1]] };
    expect(sukoroProgress(canon, {})).toBe(0);
    expect(sukoroProgress(canon, { "1,0": 3, "2,0": X, "0,1": O })).toBe(50);
    expect(sukoroProgress({ cells: [[1, 1]] }, {})).toBe(0);
    for (const [c, values] of samples) expect(sukoroProgress(c, crossed(c, values))).toBe(100);
  });

  it("lists format problems and misread warnings", () => {
    for (const [canon] of samples) {
      expect(sukoroFormatProblems(canon)).toEqual([]);
      expect(sukoroWarnings(canon)).toEqual([]);
    }
    expect(sukoroFormatProblems({ cells: [[2, 0], [0]] }).map((p) => p.message)).toEqual(["Row 2 has 1 cells, not 2"]);
    expect(sukoroFormatProblems({ cells: [[5, -1]] })).toHaveLength(2);
    expect(sukoroWarnings({ cells: [[0, 0]] }).map((p) => p.message)).toEqual(["No givens"]);
    expect(sukoroWarnings({ cells: [[3, 0], [0, 2]] }).map((p) => p.message)).toEqual(["R1C1: 3 is more than its 2 neighbours"]);
    expect(sukoroWarnings({ cells: [[1, 1], [0, 0]] })).toHaveLength(2);
  });
});
