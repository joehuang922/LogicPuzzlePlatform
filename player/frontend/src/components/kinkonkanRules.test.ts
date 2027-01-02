import { describe, expect, it } from "vitest";
import { KinkonkanCanon } from "../types/canon";
import { createEmptyKinkonkan, resize } from "./KinkonkanEditor";
import {
  BACKSLASH,
  DOT,
  brokenClues,
  clueLights,
  fromValues,
  kinkonkanFormatProblems,
  kinkonkanProgress,
  kinkonkanWarnings,
  toValues,
  traceLight,
  validateKinkonkan,
} from "./kinkonkanRules";

// The example on the rules page, and its printed answer.
const example: KinkonkanCanon = {
  grids: {
    h: [[0, 1, 1, 1, 0], [1, 1, 0, 0, 1], [1, 0, 0, 1, 1], [0, 1, 1, 1, 0]],
    v: [[0, 1, 0, 0], [1, 0, 1, 1], [0, 1, 1, 0], [1, 1, 0, 1], [0, 0, 1, 0]],
  },
  clues: {
    top: ["", "D2", "", "E3", ""],
    right: ["B2", "B2", "", "F1", "E3"],
    bottom: ["", "A1", "D2", "C1", "F1"],
    left: ["", "C1", "A1", "", ""],
  },
};
const answer = [[1, 0, 0, 1, 0], [0, 0, 0, 2, 0], [0, 2, 2, 0, 0], [0, 0, 0, 0, 1], [2, 0, 0, 0, 0]];
const empty = answer.map((row) => row.map(() => 0));
const withCells = (cells: Record<string, number>) => fromValues(5, 5, Object.fromEntries(Object.entries(cells).map(([k, v]) => [`c:${k}`, v])));

describe("kinkonkan rules", () => {
  it("accepts the printed answer, with or without dots, and nothing short of it", () => {
    expect(validateKinkonkan(example, answer)).toBe(true);
    expect(validateKinkonkan(example, answer.map((row) => row.map((x) => x || DOT)))).toBe(true);
    answer.forEach((row, r) =>
      row.forEach((x, c) => {
        if (x === 0) return;
        for (const other of [0, 3 - x]) {
          const cells = answer.map((line) => [...line]);
          cells[r][c] = other;
          expect(validateKinkonkan(example, cells)).toBe(false);
        }
      })
    );
  });

  it("turns light at mirrors, on both faces", () => {
    expect(traceLight(empty, { side: "top", index: 1 })).toMatchObject({ count: 0, exit: { side: "bottom", index: 1 } });
    expect(traceLight(answer, { side: "top", index: 3 })).toMatchObject({ count: 3, exit: { side: "right", index: 4 } });
    expect(traceLight(answer, { side: "right", index: 0 })).toMatchObject({ count: 2, exit: { side: "right", index: 1 } });
  });

  it("lights every clue, once per joined letter", () => {
    const solved = clueLights(example, answer);
    expect(solved.map((light) => light.letter).sort()).toEqual(["A", "B", "C", "D", "E", "F"]);
    expect(solved.every((light) => light.joined && !light.second)).toBe(true);

    // Without mirrors nothing is joined; A1 below column 2 and D2 above it share one way.
    const bare = clueLights(example, empty);
    expect(bare).toHaveLength(12);
    expect(bare.some((light) => light.joined)).toBe(false);
    expect(bare.filter((light) => light.second)).toHaveLength(3);
    expect(clueLights(example, empty, "E").map((light) => light.count)).toEqual([0, 0]);
  });

  it("errors: only what decided cells already break", () => {
    expect(brokenClues(example, empty)).toEqual({ cells: new Set(), clues: new Set() });
    expect(brokenClues(example, answer)).toEqual({ cells: new Set(), clues: new Set() });
    // Two mirrors in one room.
    expect(brokenClues(example, withCells({ "0,0": 1, "1,0": 1 })).cells).toEqual(new Set(["0,0", "1,0"]));
    // A room of dots only.
    expect(brokenClues(example, withCells({ "3,4": DOT, "4,4": DOT, "4,3": DOT })).cells).toEqual(new Set(["3,4", "4,4", "4,3"]));
    // F1 from the right meets the wrong mirror and leaves at once to the top through settled cells.
    const wrong = { "3,4": BACKSLASH, "2,4": DOT, "1,4": DOT };
    expect(brokenClues(example, withCells(wrong)).clues).toEqual(new Set());
    expect(brokenClues(example, withCells({ ...wrong, "0,4": DOT })).clues).toEqual(new Set(["right:3"]));
  });

  it("counts rooms with exactly one mirror as progress", () => {
    expect(kinkonkanProgress(example, empty)).toBe(0);
    expect(kinkonkanProgress(example, answer)).toBe(100);
    expect(kinkonkanProgress(example, withCells({ "0,0": 1, "1,0": 1, "3,4": 2 }))).toBeCloseTo(100 / 7);
  });

  it("keeps player values, dropping what isn't on the board", () => {
    expect(toValues(fromValues(2, 2, { "c:0,1": 1, "c:1,1": 3, "c:5,0": 1, "c:0,0": 9, "m:0,0": 1 }))).toEqual({ "c:0,1": 1, "c:1,1": 3 });
  });

  it("format problems: clue lists, walls, unreadable and unpaired clues", () => {
    const say = (canon: KinkonkanCanon) => kinkonkanFormatProblems(canon).map((p) => p.message);
    const clues = (change: Partial<KinkonkanCanon["clues"]>) => say({ ...example, clues: { ...example.clues, ...change } });
    expect(say(example)).toEqual([]);
    expect(clues({ right: ["B2"] })).toEqual(["Clues on opposite sides differ in length"]);
    expect(say({ ...example, grids: { h: [], v: example.grids.v } })).toEqual(["Walls don't match the 5x5 grid"]);
    const open = createEmptyKinkonkan(2, 2);
    expect(say({ ...open, grids: { ...open.grids, h: [[1, 0]] } })).toEqual(["Wall at R1C1 doesn't close off a room"]);
    expect(clues({ left: ["", "C1", "A1", "", "7"] })).toEqual([`"7" left of row 5 isn't a letter and a number`]);
    expect(clues({ left: ["", "", "A1", "", ""] })).toEqual(["Letter C appears once, not twice"]);
    expect(clues({ left: ["A1", "C1", "A1", "", ""] })).toEqual(["Letter A appears 3 times, not twice"]);
    expect(clues({ left: ["", "C3", "A1", "", ""] })).toEqual(["Letter C has two numbers, 1 and 3"]);
  });

  it("warnings: no clues, one room, a skipped letter", () => {
    expect(kinkonkanWarnings(example)).toEqual([]);
    expect(kinkonkanWarnings(createEmptyKinkonkan(3, 3)).map((p) => p.message)).toEqual(["No clues", "Only one room"]);
    const swap = (list: string[]) => list.map((x) => x.replace("F", "H"));
    const { top, right, bottom, left } = example.clues;
    const skipped = { ...example, clues: { top: swap(top), right: swap(right), bottom: swap(bottom), left: swap(left) } };
    expect(kinkonkanWarnings(skipped).map((p) => p.message)).toEqual(["No clue uses F, G"]);
  });

  it("resizing keeps clues on the border and walls off the new cells", () => {
    const wider = resize(example, 5, 6);
    expect(kinkonkanFormatProblems(wider)).toEqual([]);
    expect(wider.clues).toEqual({ ...example.clues, top: [...example.clues.top, ""], bottom: [...example.clues.bottom, ""] });
    expect(resize(wider, 5, 5)).toEqual(example);
  });
});
