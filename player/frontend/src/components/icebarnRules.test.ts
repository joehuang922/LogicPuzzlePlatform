import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { IcebarnCanon } from "../types/canon";
import {
  Loop,
  brokenClues,
  fromValues,
  icebarnFormatProblems,
  icebarnProgress,
  icebarnWarnings,
  knownDirections,
  validateIcebarn,
} from "./icebarnRules";

const read = (name: string) => JSON.parse(readFileSync(new URL(`../../../../docs/icebarn/${name}.json`, import.meta.url), "utf8"));
const NAMES = ["rules-example", "board-icebarn-1", "board-icebarn-2", "board-icebarn-3"];
const example: IcebarnCanon = read("rules-example.canon");
const answer: Loop = read("rules-example.solution").edges;
const draw = (...keys: string[]) => fromValues(5, 5, Object.fromEntries(keys.map((key) => [key, 1]))).loop;
const without = (line: Loop, kind: "h" | "v", r: number, c: number): Loop => {
  const next = { h: line.h.map((row) => [...row]), v: line.v.map((row) => [...row]) };
  next[kind][r][c] = 0;
  return next;
};
const sorted = (keys: Set<string>) => [...keys].sort();

describe("icebarn rules", () => {
  it.each(NAMES)("accepts the answer of %s, with nothing broken, and no answer short of a segment", (name) => {
    const canon: IcebarnCanon = read(`${name}.canon`);
    const line: Loop = read(`${name}.solution`).edges;
    expect(validateIcebarn(canon, line)).toBe(true);
    expect(icebarnProgress(canon, line)).toBe(100);
    expect(brokenClues(canon, line)).toEqual({ segments: new Set(), arrows: new Set(), ice: new Set() });
    expect(icebarnFormatProblems(canon)).toEqual([]);
    expect(icebarnWarnings(canon)).toEqual([]);
    for (const kind of ["h", "v"] as const) {
      line[kind].forEach((row, r) =>
        row.forEach((x, c) => x === 1 && expect(validateIcebarn(canon, without(line, kind, r, c))).toBe(false))
      );
    }
    // Every segment's direction is known, and agrees with the printed arrows.
    const known = knownDirections(canon, line);
    expect(known.length).toBe([...line.h, ...line.v].flat().filter((x) => x === 1).length);
  });

  it("rejects the answer with IN and OUT swapped: the arrows point the wrong way", () => {
    const swapped = { ...example, in: example.out, out: example.in };
    expect(validateIcebarn(swapped, answer)).toBe(false);
    expect(sorted(brokenClues(swapped, answer).arrows)).toEqual(["h:1,2", "in", "out", "v:0,0", "v:3,1"]);
  });

  it("starts at 0 and counts arrows and ice areas", () => {
    expect(icebarnProgress(example, draw())).toBe(0);
    // Three arrows and six areas: one arrow, then one area.
    expect(icebarnProgress(example, draw("v:0,0"))).toBeCloseTo(100 / 9);
    expect(icebarnProgress(example, draw("v:0,0", "h:0,0"))).toBeCloseTo(200 / 9);
  });

  it("knows the direction from IN, and from an arrow however the line turns", () => {
    expect(knownDirections(example, draw("v:3,0", "h:2,1"))).toEqual([{ key: "v:3,0", d: 0 }]);
    // (0,1) is ice: the line comes in from the right, goes down the arrow and turns right.
    expect(knownDirections(example, draw("h:0,1", "h:0,0", "v:0,0", "h:1,0"))).toEqual(
      expect.arrayContaining([
        { key: "h:0,1", d: 3 },
        { key: "h:0,0", d: 3 },
        { key: "v:0,0", d: 2 },
        { key: "h:1,0", d: 1 },
      ])
    );
  });

  it("marks turns on ice, branches, IN's included, and loops, but not a crossing", () => {
    expect(sorted(brokenClues(example, draw("h:0,0", "v:0,1")).segments)).toEqual(["h:0,0", "v:0,1"]);
    expect(sorted(brokenClues(example, draw("h:1,0", "h:1,1", "v:1,1")).segments)).toEqual(["h:1,0", "h:1,1", "v:1,1"]);
    expect(sorted(brokenClues(example, draw("h:4,0", "v:3,0")).segments)).toEqual(["h:4,0", "v:3,0"]);
    const loop = draw("h:1,0", "v:1,0", "v:1,1", "h:2,0");
    expect(brokenClues({ ...example, cells: example.cells.map((row) => row.map(() => 0)) }, loop).segments.size).toBe(4);
    expect(brokenClues(example, draw("h:2,0", "h:2,1", "v:1,1", "v:2,1")).segments.size).toBe(0);
  });

  it("marks arrows one stretch of line can't both follow", () => {
    // Down at (0,0), on to the right arrow, and one that points back.
    const canon = { ...example, arrows: { ...example.arrows, h: example.arrows.h.map((row) => [...row]) } };
    canon.arrows.h[1][1] = 2;
    const line = draw("v:0,0", "h:1,0", "h:1,1", "h:1,2");
    expect(sorted(brokenClues(canon, line).arrows)).toEqual(["h:1,1", "h:1,2", "v:0,0"]);
    expect(knownDirections(canon, line)).toEqual([]);
  });

  it("marks what a finished line misses", () => {
    const line = draw("h:4,0", "h:4,1", "h:4,2", "h:4,3", "v:3,4", "h:0,0");
    const broken = brokenClues(example, line);
    expect(sorted(broken.segments)).toEqual(["h:0,0"]);
    expect(sorted(broken.arrows)).toEqual(["h:1,2", "v:0,0", "v:3,1"]);
    expect(sorted(broken.ice)).toEqual(["0,1", "0,2", "1,4", "2,1", "2,3", "3,0"]);
  });

  it("finds format problems and warnings", () => {
    expect(icebarnFormatProblems({ ...example, out: example.in })[0].message).toMatch(/same place/);
    expect(icebarnFormatProblems({ ...example, in: { side: "top", index: 5 } })[0].message).toBe("IN is off the board");
    expect(icebarnFormatProblems({ ...example, arrows: { ...example.arrows, v: [] } })[0].message).toMatch(/match/);
    const h = example.arrows.h.map((row) => [...row]);
    h[1][0] = 2; // (1,0) has the down arrow above it
    expect(icebarnWarnings({ ...example, arrows: { ...example.arrows, h } }).map((w) => w.message)).toEqual(["Two arrows point into R2C1"]);
  });
});
