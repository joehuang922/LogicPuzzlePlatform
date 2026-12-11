import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DotPlateCanon } from "../types/canon";
import {
  CROSS,
  LINE,
  answerToValues,
  createEmptyDotPlate,
  dotPlateErrors,
  dotPlateFormatProblems,
  dotPlateProgress,
  dotPlateWarnings,
  fromValues,
  toAnswer,
  toValues,
  validateDotPlate,
} from "./dotPlateRules";

// The rule sheet's 4x4 example and its (unique) answer.
const example: DotPlateCanon = JSON.parse(
  readFileSync(join(__dirname, "../../../../docs/dot-plate/rule.canon.json"), "utf8")
);
const solution = {
  h: [[1, 0, 1, 0], [0, 1, 0, 1], [0, 1, 1, 0]],
  v: [[0, 0, 1], [1, 1, 0], [0, 1, 1], [1, 0, 0]],
};
const clone = (e: { h: number[][]; v: number[][] }) => ({ h: e.h.map((r) => [...r]), v: e.v.map((r) => [...r]) });

describe("validateDotPlate", () => {
  it("accepts the example's answer", () => {
    expect(validateDotPlate(example, solution)).toBe(true);
    expect(dotPlateProgress(example, solution)).toBe(100);
  });

  it("rejects a missing given line", () => {
    const e = clone(solution);
    e.v[2][2] = 0;
    expect(validateDotPlate(example, e)).toBe(false);
  });

  it("rejects a dot with 4 lines and a dead end", () => {
    const four = clone(solution);
    four.h[2][1] = LINE; // dot (3,2) already has 3
    four.h[2][2] = LINE;
    four.v[2][1] = LINE;
    four.v[3][1] = LINE;
    expect(validateDotPlate(example, four)).toBe(false);
    const dead = clone(solution);
    dead.v[3][2] = LINE;
    expect(validateDotPlate(example, dead)).toBe(false);
  });

  it("rejects rectangles and 2x2 squares", () => {
    const empty = createEmptyDotPlate(3, 3);
    // A vertical domino cut off the left column: a rectangle.
    const l = { h: [[0, 0, 0], [0, 0, 0]], v: [[1, 0], [1, 0], [0, 0]] };
    l.h[1][0] = LINE;
    expect(validateDotPlate(empty, l)).toBe(false);
    // The undivided board is a rectangle.
    expect(validateDotPlate(empty, { h: [[0, 0, 0], [0, 0, 0]], v: [[0, 0], [0, 0], [0, 0]] })).toBe(false);
  });
});

describe("values", () => {
  it("round-trips lines and crosses, givens forced and omitted", () => {
    const values = { "h:0,0": LINE, "v:1,1": CROSS, "v:2,2": LINE, "h:9,9": LINE };
    const edges = fromValues(example, values);
    expect(edges.h[0][0]).toBe(LINE);
    expect(edges.v[1][1]).toBe(CROSS);
    expect(edges.v[2][2]).toBe(LINE); // given
    expect(toValues(example, edges)).toEqual({ "h:0,0": LINE, "v:1,1": CROSS });
    const answer = toAnswer(example, values);
    expect(answer.grids.v[2][2]).toBe(LINE);
    expect(answerToValues(example, answer)).toEqual({ "h:0,0": LINE, "v:1,1": CROSS });
  });
});

describe("progress", () => {
  it("is 0 on the undivided board", () => {
    expect(dotPlateProgress(example, fromValues(example, {}))).toBe(0);
  });
});

describe("dotPlateErrors", () => {
  it("rings a dot that can't reach 3 and a dot past 3", () => {
    const e = fromValues(example, { "h:0,0": CROSS });
    expect(dotPlateErrors(example, e).dots).toEqual(new Set(["1,0"]));
    const over = fromValues(example, { "h:2,1": LINE, "h:2,2": LINE, "v:2,1": LINE, "v:3,1": LINE });
    expect(dotPlateErrors(example, over).dots.has("3,2")).toBe(true);
  });

  it("marks a dead end against crosses and a crossed-in 2x2", () => {
    const e = fromValues(example, { "h:0,0": LINE, "h:0,1": CROSS, "v:0,0": CROSS, "v:1,0": CROSS });
    expect(dotPlateErrors(example, e).lines).toEqual(new Set(["h:0,0"]));
    const sq = fromValues(example, { "h:0,0": CROSS, "h:0,1": CROSS, "v:0,0": CROSS, "v:1,0": CROSS });
    expect(dotPlateErrors(example, sq).cells).toEqual(new Set(["0,0", "0,1", "1,0", "1,1"]));
  });

  it("marks nothing on the fresh board", () => {
    const e = dotPlateErrors(example, fromValues(example, {}));
    expect(e.dots.size + e.cells.size + e.lines.size).toBe(0);
  });
});

describe("format problems", () => {
  it("accepts the example", () => {
    expect(dotPlateFormatProblems(example)).toEqual([]);
    expect(dotPlateWarnings(example)).toEqual([]);
  });

  it("rejects a corner dot, a dot with 4 lines and misfit grids", () => {
    const corner = createEmptyDotPlate(3, 3);
    corner.dots[0][3] = 1;
    expect(dotPlateFormatProblems(corner)[0].message).toMatch(/corner/);
    const four = createEmptyDotPlate(3, 3);
    four.dots[1][1] = 1;
    four.grids.h[0][0] = four.grids.h[0][1] = four.grids.v[0][0] = four.grids.v[1][0] = 1;
    expect(dotPlateFormatProblems(four)[0].point).toEqual([1, 1]);
    const misfit = createEmptyDotPlate(3, 3);
    misfit.grids.v.pop();
    expect(dotPlateFormatProblems(misfit)).toHaveLength(1);
    expect(dotPlateWarnings(createEmptyDotPlate(3, 3))).toHaveLength(1);
  });
});

describe("docs samples", () => {
  const dir = join(__dirname, "../../../../docs/dot-plate");
  for (const name of ["rule", "board-dot-plate-1", "board-dot-plate-2", "board-dot-plate-3"]) {
    it(`${name}: the solver's unique solution solves it`, () => {
      const canon: DotPlateCanon = JSON.parse(readFileSync(join(dir, `${name}.canon.json`), "utf8"));
      const { grids } = JSON.parse(readFileSync(join(dir, `${name}.solution.json`), "utf8"));
      expect(dotPlateFormatProblems(canon)).toEqual([]);
      expect(validateDotPlate(canon, grids)).toBe(true);
      expect(dotPlateProgress(canon, grids)).toBe(100);
    });
  }
});
