import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classify, solve } from "../../drivers";
import { gate } from "../../gate";
import { nextHint } from "../../hint";
import { CellValues } from "../../types";
import { PROBE_GRID } from "../nonogram/fixtures";
import { lineStatus } from "./board";
import { ColorNonogramCanon, ColorNonogramModel, ColorRun, analyzeLine } from "./model";
import { revealStep } from "./techniques";

const SAMPLE = JSON.parse(
  readFileSync(new URL("../../../../../docs/color-nonogram/board-color-nonogram-1.canon.json", import.meta.url), "utf8")
) as ColorNonogramCanon;

/** The runs of a line of values (0 = empty, c = color). */
function lineRuns(line: number[]): ColorRun[] {
  const out: ColorRun[] = [];
  line.forEach((v, i) => {
    if (v === 0) return;
    if (i > 0 && line[i - 1] === v) out[out.length - 1].count++;
    else out.push({ count: 1, color: v });
  });
  return out;
}

const canonOf = (grid: number[][], palette: string[]): ColorNonogramCanon => ({
  palette,
  rowClues: grid.map(lineRuns),
  colClues: grid[0].map((_, c) => lineRuns(grid.map((row) => row[c]))),
});

function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
}

const run = (count: number, color: number): ColorRun => ({ count, color });

/** Follow hints until none fires; every step must agree with `solution`. */
function playOut(canon: ColorNonogramCanon, solution: number[][]) {
  const cols = canon.colClues.length;
  const values: CellValues = {};
  const used = new Set<string>();
  for (;;) {
    const step = nextHint(71, canon, values);
    if (!step) break;
    used.add(step.technique);
    expect(step.placements?.length).toBeGreaterThan(0);
    for (const { cell, value } of step.placements!) {
      const r = Math.floor(cell / cols);
      const c = cell % cols;
      expect(values[`${c},${r}`]).toBeUndefined();
      expect(value).toBe(solution[r][c] || -1);
      values[`${c},${r}`] = value;
    }
  }
  return { values, used };
}

describe("color line solver", () => {
  it("lets different colors touch but separates equal ones", () => {
    expect(analyzeLine([7, 7, 7], [run(2, 1), run(1, 2)])!.masks).toEqual([2, 2, 4]);
    expect(analyzeLine([7, 7, 7], [run(1, 1), run(1, 1)])!.masks).toEqual([2, 1, 2]);
    expect(analyzeLine([7, 7, 7], [run(2, 1), run(1, 1)])).toBeNull();
  });

  it("agrees with brute force on random short lines", () => {
    const rnd = rng(42);
    for (let t = 0; t < 1500; t++) {
      const n = 1 + Math.floor(rnd() * 7);
      const truth = Array.from({ length: n }, () => Math.floor(rnd() * 3));
      const runs = lineRuns(truth);
      const honest = rnd() < 0.7;
      const cells = truth.map((v) => {
        const mask = Math.floor(rnd() * 8);
        return rnd() < 0.5 ? 7 : honest ? mask | (1 << v) : mask;
      });
      const want = new Array<number>(n).fill(0);
      let any = false;
      for (let code = 0; code < 3 ** n; code++) {
        const line = Array.from({ length: n }, (_, i) => Math.floor(code / 3 ** i) % 3);
        if (line.some((v, i) => !(cells[i] & (1 << v)))) continue;
        if (JSON.stringify(lineRuns(line)) !== JSON.stringify(runs)) continue;
        any = true;
        line.forEach((v, i) => (want[i] |= 1 << v));
      }
      expect(analyzeLine(cells, runs)?.masks ?? null).toEqual(any ? want : null);
    }
  });
});

describe("color nonogram gate", () => {
  it("proves the magazine sample unique: a pagoda", () => {
    const result = gate(71, SAMPLE)!;
    expect(result.verdict).toBe("unique");
    const { cells } = result.solution as { cells: number[][] };
    expect(canonOf(cells, SAMPLE.palette)).toEqual(SAMPLE);
  });

  it("tells multiple and none apart", () => {
    const one = (color: number) => [run(1, color)];
    expect(classify(ColorNonogramModel.fromCanon({ palette: ["red"], rowClues: [one(1), one(1)], colClues: [one(1), one(1)] }))).toBe("multiple");
    // Same cell count, different colors: no solution.
    expect(classify(ColorNonogramModel.fromCanon({ palette: ["red", "blue"], rowClues: [one(1)], colClues: [one(2)] }))).toBe("none");
  });

  it("never misjudges random pictures", () => {
    const rnd = rng(7);
    for (let t = 0; t < 30; t++) {
      const grid = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => (rnd() < 0.3 ? 0 : 1 + Math.floor(rnd() * 3))));
      const canon = canonOf(grid, ["red", "blue", "black"]);
      const model = ColorNonogramModel.fromCanon(canon);
      const verdict = classify(model);
      expect(verdict).not.toBe("none");
      expect(canonOf(solve(model)!, canon.palette)).toEqual(canon);
      if (verdict === "unique") expect(solve(model)).toEqual(grid);
    }
  });
});

describe("color nonogram hints", () => {
  it("solves the sample from an empty board", () => {
    const solution = solve(ColorNonogramModel.fromCanon(SAMPLE))!;
    const { values } = playOut(SAMPLE, solution);
    expect(Object.keys(values)).toHaveLength(625);
  });

  it("uses crossing colors, always correctly", () => {
    const rnd = rng(3);
    const used = new Set<string>();
    for (let t = 0; t < 60; t++) {
      const grid = Array.from({ length: 7 }, () => Array.from({ length: 7 }, () => (rnd() < 0.4 ? 0 : 1 + Math.floor(rnd() * 3))));
      const canon = canonOf(grid, ["red", "blue", "black"]);
      if (classify(ColorNonogramModel.fromCanon(canon)) !== "unique") continue;
      playOut(canon, grid).used.forEach((u) => used.add(u));
    }
    expect(used).toContain("crossing-colors");
  });

  it("finds a two-line step where no single line moves (Nonogram's PROBE board in one color)", () => {
    const canon = canonOf(PROBE_GRID, ["black"]);
    expect(playOut(canon, PROBE_GRID).used).toContain("two-lines");
  });

  it("flags a line that can't fit, and names colors", () => {
    const step = nextHint(71, SAMPLE, { "0,0": 1 })!; // row 1 starts with blue, not black
    expect(step.technique).toBe("line-contradiction");
    expect(step.explanation).toContain("Row 1 (clue 3 blue, 1 blue, 1 black, 8 blue)");
  });

  it("reveals from the stored solution", () => {
    const step = revealStep(SAMPLE, { "0,0": 4 }, solve(ColorNonogramModel.fromCanon(SAMPLE)))!;
    expect(step.placements).toEqual([{ cell: 1, value: 4 }]);
    expect(revealStep(SAMPLE, {}, null)).toBeNull();
  });
});

describe("run status", () => {
  it("dims a run once it is painted and can't be anywhere else", () => {
    const runs = [run(2, 1), run(1, 2)];
    expect(lineStatus([1, 1, 0, 0, 0], runs, 2)).toEqual(["satisfied", "normal"]);
    expect(lineStatus([1, 1, 2, 0, 0], runs, 2)).toEqual(["satisfied", "satisfied"]);
    expect(lineStatus([1, 0, 0, 0, 0], runs, 2)).toEqual(["normal", "normal"]);
    expect(lineStatus([2, 0, 0, 0, 0], runs, 2)).toEqual(["error", "error"]);
    // Two equal runs: one painted cell could be either.
    expect(lineStatus([0, 0, 1, 0, 0], [run(1, 1), run(1, 1)], 1)).toEqual(["normal", "normal"]);
  });
});
