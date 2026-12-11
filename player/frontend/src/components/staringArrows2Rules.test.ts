import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { StaringArrows2Canon } from "../types/canon";
import {
  DOT,
  DOWN,
  EMPTY,
  LEFT,
  RIGHT,
  UP,
  answerToValues,
  cycleEditorCell,
  fromValues,
  resizeStaringArrows2,
  staringArrows2Errors,
  staringArrows2FormatProblems,
  staringArrows2Progress,
  staringArrows2Warnings,
  toAnswer,
  toValues,
  validPairs,
  validateStaringArrows2,
} from "./staringArrows2Rules";

const DOCS = join(__dirname, "../../../../docs/staring-arrows-2");
const load = (name: string) => JSON.parse(readFileSync(join(DOCS, name), "utf8"));

// The rule sheet's 4x4 example and its (unique) answer.
const EXAMPLE: StaringArrows2Canon = load("rule.canon.json");
const SOLUTION: number[][] = load("rule.solution.json").arrows;

describe("staringArrows2Rules", () => {
  it("accepts every docs solution", () => {
    for (const name of ["rule", "board-staring-arrows-2-1", "board-staring-arrows-2-2", "board-staring-arrows-2-3"]) {
      const canon: StaringArrows2Canon = load(`${name}.canon.json`);
      const arrows: number[][] = load(`${name}.solution.json`).arrows;
      expect(validateStaringArrows2(canon, arrows), name).toBe(true);
      expect(staringArrows2Errors(canon, arrows).arrows.size, name).toBe(0);
      expect(staringArrows2FormatProblems(canon), name).toEqual([]);
    }
  });

  it("round-trips values and answers, dropping input on black cells", () => {
    const values = toValues(SOLUTION);
    expect(values["0,0"]).toBe(DOWN);
    expect(values["0,1"]).toBeUndefined();
    expect(toAnswer(EXAMPLE, values).arrows).toEqual(SOLUTION);
    expect(answerToValues(EXAMPLE, { arrows: SOLUTION })).toEqual(values);
    expect(fromValues(EXAMPLE, { "0,1": UP, "3,3": DOWN, "2,2": DOT, "2,1": 9 })[2]).toEqual([0, 0, DOT, 0]);
    expect(answerToValues(EXAMPLE, null)).toEqual({});
  });

  it("finds valid pairs and their coverage", () => {
    expect(validPairs(EXAMPLE, SOLUTION)).toEqual([
      [0, 0, 3, 0],
      [0, 2, 3, 2],
      [1, 1, 1, 3],
    ]);
    // 10 of 13 white cells lie on a pair.
    expect(staringArrows2Progress(EXAMPLE, SOLUTION)).toBe(77);
    expect(staringArrows2Progress(EXAMPLE, fromValues(EXAMPLE, {}))).toBe(0);
  });

  it("rejects neighbours, a third arrow, a wrong count and disconnected free cells", () => {
    const g = fromValues(EXAMPLE, {});
    expect(validateStaringArrows2(EXAMPLE, g)).toBe(false); // numbers unmet
    // A pair with no cell between.
    const adj = SOLUTION.map((row) => [...row]);
    adj[1][1] = EMPTY;
    adj[1][2] = RIGHT;
    expect(validateStaringArrows2(EXAMPLE, adj)).toBe(false);
    expect(staringArrows2Errors(EXAMPLE, adj).arrows.has("1,2")).toBe(true);
    // A 3x3 board: a vertical pair leaves the free cells connected through the middle.
    const canon: StaringArrows2Canon = { cells: [[-1, -1, -1], [-1, -1, -1], [-1, -1, -1]] };
    const split = [
      [0, DOWN, 0],
      [0, 0, 0],
      [0, UP, 0],
    ];
    expect(validateStaringArrows2(canon, split)).toBe(true);
    const wall = [
      [DOWN, 0, 0],
      [RIGHT, 0, LEFT],
      [UP, 0, 0],
    ];
    // (1,0) faces (1,2) but (0,0)'s first arrow ahead is (1,0), pointing sideways.
    expect(validateStaringArrows2(canon, wall)).toBe(false);
  });

  it("marks only definite errors", () => {
    const canon: StaringArrows2Canon = { cells: [[-1, -1, -1, -1], [1, -1, -1, -1]] };
    // An arrow with open cells ahead is fine; with only dots ahead it is an error.
    let g = fromValues(canon, { "0,0": RIGHT });
    expect(staringArrows2Errors(canon, g).arrows.size).toBe(0);
    g = fromValues(canon, { "0,0": RIGHT, "0,2": DOT, "0,3": DOT });
    expect(staringArrows2Errors(canon, g).arrows.has("0,0")).toBe(true);
    // The 1 with two arrows beside it, and with none possible.
    g = fromValues(canon, { "0,0": DOWN, "1,1": LEFT });
    expect(staringArrows2Errors(canon, g).clues.has("1,0")).toBe(true);
    g = fromValues(canon, { "0,0": DOT, "1,1": DOT });
    expect(staringArrows2Errors(canon, g).clues.has("1,0")).toBe(true);
    // Dotted cells cut apart by arrows.
    g = fromValues(canon, { "0,0": DOT, "1,1": RIGHT, "0,3": DOT });
    expect([...staringArrows2Errors(canon, g).dots].sort()).toEqual([]);
    g = fromValues(canon, { "0,0": DOT, "0,1": DOWN, "1,1": UP, "0,2": DOT });
    expect([...staringArrows2Errors(canon, g).dots].sort()).toEqual(["0,0", "0,2"]);
  });

  it("lists format problems and warnings", () => {
    expect(staringArrows2FormatProblems({ cells: [[-1, -1], [-1]] })[0].message).toMatch(/rectangular/);
    expect(staringArrows2FormatProblems({ cells: [[-1]] })[0].message).toMatch(/2x2/);
    const big = staringArrows2FormatProblems({ cells: [[3, -1], [-1, -1]] });
    expect(big).toEqual([{ message: "The 3 at R1C1 has only 2 white neighbours", cell: [0, 0] }]);
    expect(staringArrows2Warnings({ cells: [[-1, -1], [-1, -1]] }).map((w) => w.message)).toEqual(["No numbers"]);
    expect(staringArrows2Warnings({ cells: [[5, 0], [5, 5]] }).map((w) => w.message)).toEqual(["No white cells"]);
  });

  it("cycles editor cells and resizes", () => {
    expect([-1, 5, 0, 1, 2, 3, 4].map((v) => cycleEditorCell(v))).toEqual([5, 0, 1, 2, 3, 4, -1]);
    expect(cycleEditorCell(-1, -1)).toBe(4);
    expect(resizeStaringArrows2({ cells: [[0, -1], [-1, 5]] }, 3, 1).cells).toEqual([[0], [-1], [-1]]);
  });
});

describe("StaringArrows2Board input", async () => {
  const { applyClick, applyDrag, dragTarget } = await import("./StaringArrows2Board");
  const empty = fromValues(EXAMPLE, {});

  it("snaps a drag onto the start's row or column", () => {
    expect(dragTarget(4, 4, [1, 1], 3.2, 1.9)).toEqual([1, 3]);
    expect(dragTarget(4, 4, [1, 1], 1.6, 3.5)).toEqual([3, 1]);
    expect(dragTarget(4, 4, [1, 1], 9, 1.5)).toEqual([1, 3]);
  });

  it("places a pair, a single arrow, or nothing", () => {
    expect(applyDrag(EXAMPLE, empty, [0, 0], [3, 0])!.map((row) => row[0])).toEqual([DOWN, 0, 0, UP]);
    const single = applyDrag(EXAMPLE, empty, [1, 1], [1, 2])!;
    expect(single[1]).toEqual([0, RIGHT, 0, 0]);
    expect(applyDrag(EXAMPLE, empty, [1, 3], [0, 3])).toBeNull(); // the end is black
    expect(applyDrag(EXAMPLE, empty, [1, 1], [1, 1])).toBeNull();
  });

  it("clicks: empty -> dot -> empty, an arrow clears", () => {
    const dot = applyClick(empty, 2, 2);
    expect(dot[2][2]).toBe(DOT);
    expect(applyClick(dot, 2, 2)[2][2]).toBe(EMPTY);
    expect(applyClick(SOLUTION, 0, 0)[0][0]).toBe(EMPTY);
  });
});
