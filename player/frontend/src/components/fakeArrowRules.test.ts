import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import { FakeArrowCanon } from "../types/canon";
import {
  DOT,
  Loop,
  SHADED,
  arrowSigns,
  brokenClues,
  fakeArrowFormatProblems,
  fakeArrowProgress,
  fakeArrowWarnings,
  fakesOf,
  fromValues,
  toAnswer,
  toValues,
  validateFakeArrow,
} from "./fakeArrowRules";

const DOCS = join(__dirname, "../../../../docs/fake-arrow");
const load = (name: string) => JSON.parse(readFileSync(join(DOCS, name), "utf8"));
const samples = readdirSync(DOCS)
  .filter((f) => f.endsWith(".solution.json"))
  .map((f) => f.replace(".solution.json", ""));

const rule = load("rule.canon.json") as FakeArrowCanon;
const ruleSolution = load("rule.solution.json") as { edges: Loop; fakes: number[][] };
const copyLoop = (l: Loop): Loop => ({ h: l.h.map((r) => [...r]), v: l.v.map((r) => [...r]) });
const marksFrom = (fakes: number[][]): number[][] => fakes.map((row) => row.map((f) => (f === 1 ? SHADED : 0)));

describe("fake arrow rules", () => {
  it("accepts every sample's solution", () => {
    expect(samples.length).toBe(6);
    for (const name of samples) {
      const canon = load(`${name}.canon.json`) as FakeArrowCanon;
      const sol = load(`${name}.solution.json`);
      expect(validateFakeArrow(canon, sol.edges, marksFrom(sol.fakes)), name).toBe(true);
    }
  });

  it("rejects a wrong painting", () => {
    const loop = ruleSolution.edges;
    const marks = marksFrom(ruleSolution.fakes);
    // Unpaint a fake: its room has none.
    const unpainted = marks.map((r) => [...r]);
    unpainted[1][1] = 0;
    expect(validateFakeArrow(rule, loop, unpainted)).toBe(false);
    // Paint a true arrow instead of the room's fake.
    const swapped = marks.map((r) => [...r]);
    swapped[1][1] = 0;
    swapped[1][0] = SHADED;
    expect(validateFakeArrow(rule, loop, swapped)).toBe(false);
    // A dot on an arrow is only an aid.
    const dotted = marks.map((r) => [...r]);
    dotted[0][1] = DOT;
    expect(validateFakeArrow(rule, loop, dotted)).toBe(true);
  });

  it("rejects an open or branching loop", () => {
    const marks = marksFrom(ruleSolution.fakes);
    const open = copyLoop(ruleSolution.edges);
    open.h[0][0] = 0;
    expect(validateFakeArrow(rule, open, marks)).toBe(false);
  });

  it("reads arrow directions along the loop", () => {
    const signs = arrowSigns(rule, ruleSolution.edges)!;
    // The true arrows all agree; the painted ones are missed or turned in.
    const trues = [[0, 1], [0, 2], [1, 0], [2, 2], [3, 1]].map(([r, c]) => signs[r][c]);
    expect(new Set(trues).size).toBe(1);
    expect(trues[0]).not.toBe(0);
    expect(signs[1][3]).toBe(0); // turned in
    expect(signs[1][1]).toBe(0); // missed
  });

  it("round-trips values and builds the answer", () => {
    const values = toValues(ruleSolution.edges, marksFrom(ruleSolution.fakes));
    values["m:0,0"] = 1; // × on a plain cell
    values["m:0,1"] = 2; // • on an arrow
    const { loop, marks } = fromValues(4, 4, values);
    expect(loop).toEqual(ruleSolution.edges);
    expect(fakesOf(rule, marks)).toEqual(ruleSolution.fakes);
    const answer = toAnswer(rule, values);
    expect(answer.fakes).toEqual(ruleSolution.fakes);
    expect(answer.edges).toEqual(ruleSolution.edges);
    expect(answer.marks[0][0]).toBe(1);
    expect(answer.marks[0][1]).toBe(2);
    expect(answer.marks[1][1]).toBe(0);
  });

  it("measures progress by decided cells", () => {
    const empty = fromValues(4, 4, {});
    expect(fakeArrowProgress(rule, empty.loop, empty.marks)).toBe(0);
    // The solution's loop touches 12 of 16 cells, plus 1 fake off it.
    const p = fakeArrowProgress(rule, ruleSolution.edges, marksFrom(ruleSolution.fakes));
    expect(p).toBeCloseTo((14 / 16) * 100);
  });

  it("flags what more input can't fix", () => {
    const none = fromValues(4, 4, {});
    // Two painted arrows side by side, in one room.
    const marks = none.marks.map((r) => [...r]);
    marks[1][0] = SHADED;
    marks[1][1] = SHADED;
    let b = brokenClues(rule, none.loop, marks);
    expect(b.arrows.has("1,0")).toBe(true);
    expect(b.arrows.has("1,1")).toBe(true);
    // Every arrow of a room marked true.
    const dots = none.marks.map((r) => [...r]);
    dots[1][0] = DOT;
    dots[1][1] = DOT;
    b = brokenClues(rule, none.loop, dots);
    expect(b.arrows.has("1,0")).toBe(true);
    // A • arrow left sideways: (1,0) points down, a segment leaves it to the right.
    const side = { loop: copyLoop(none.loop), marks: none.marks.map((r) => [...r]) };
    side.marks[1][0] = DOT;
    side.loop.h[1][0] = 1;
    b = brokenClues(rule, side.loop, side.marks);
    expect(b.arrows.has("1,0")).toBe(true);
    // A branch.
    const branch = copyLoop(ruleSolution.edges);
    branch.h[1][0] = 1;
    b = brokenClues(rule, branch, none.marks);
    expect(b.segments.has("h:1,0")).toBe(true);
    // The solved board breaks nothing.
    b = brokenClues(rule, ruleSolution.edges, marksFrom(ruleSolution.fakes));
    expect(b.arrows.size + b.segments.size).toBe(0);
  });

  it("reports format problems and warnings", () => {
    expect(fakeArrowFormatProblems(rule)).toEqual([]);
    expect(fakeArrowWarnings(rule)).toEqual([]);
    const noArrow: FakeArrowCanon = { cells: [[1, 0], [0, 0]], grids: { h: [[0, 0]], v: [[1], [1]] } };
    expect(fakeArrowFormatProblems(noArrow).map((p) => p.message)).toEqual(["The room at R1C2 has no arrow"]);
    const stray: FakeArrowCanon = { cells: [[1, 0], [0, 0]], grids: { h: [[0, 0]], v: [[1], [0]] } };
    expect(fakeArrowFormatProblems(stray)[0].message).toMatch(/doesn't close off a room/);
    const one: FakeArrowCanon = { cells: [[1, 0], [0, 0]], grids: { h: [[0, 0]], v: [[0], [0]] } };
    expect(fakeArrowWarnings(one).map((p) => p.message)).toEqual(["Only one room"]);
  });
});

describe("fake arrow saved answers", () => {
  it("restore the values that produced them", async () => {
    const { answerToValues } = await import("./fakeArrowRules");
    const values = toValues(ruleSolution.edges, marksFrom(ruleSolution.fakes));
    values["m:0,0"] = 1;
    values["m:0,1"] = 2;
    expect(answerToValues(toAnswer(rule, values))).toEqual(values);
  });
});
