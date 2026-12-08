import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { HeyamaruCanon } from "../types/canon";
import {
  cycleState,
  fromValues,
  heyamaruErrors,
  heyamaruProgress,
  openCellsConnected,
  toValues,
  validateHeyamaru,
} from "./heyamaruRules";

const doc = (name: string) => JSON.parse(readFileSync(join(__dirname, `../../../../docs/heyamaru/${name}.json`), "utf8"));
const SAMPLES = ["example", "board-heyamaru-1", "board-heyamaru-2"];

// A 3x1 board: one room with clue 2, one unclued.
const strip: HeyamaruCanon = {
  width: 3,
  height: 1,
  rooms: [
    { r: 0, c: 0, w: 2, h: 1, clue: 2 },
    { r: 0, c: 2, w: 1, h: 1, clue: null },
  ],
};

describe("heyamaru rules", () => {
  it("solves every sample with its stored solution", () => {
    for (const name of SAMPLES) {
      const canon = doc(`${name}.canon`) as HeyamaruCanon;
      const { states } = doc(`${name}.solution`) as { states: number[][] };
      expect(validateHeyamaru(canon, states)).toBe(true);
      expect(heyamaruErrors(canon, states)).toEqual({ rooms: new Set(), cells: new Set() });
    }
  });

  it("counts dots as no circle", () => {
    const canon = doc("example.canon") as HeyamaruCanon;
    const { states } = doc("example.solution") as { states: number[][] };
    const dotted = states.map((row) => row.map((s) => (s === 0 ? 3 : s)));
    expect(validateHeyamaru(canon, dotted)).toBe(true);
  });

  it("rejects a solution with one circle changed", () => {
    const canon = doc("example.canon") as HeyamaruCanon;
    const { states } = doc("example.solution") as { states: number[][] };
    const wrong = states.map((row) => [...row]);
    wrong[0][2] = 2; // ○ → ◎: room total 2 → 3 is unclued, but now two ◎ face (0,0) with nothing between
    expect(validateHeyamaru(canon, wrong)).toBe(false);
  });

  it("marks an over-full room, and a full room off its clue", () => {
    expect(heyamaruErrors(strip, [[2, 0, 1]]).rooms).toEqual(new Set());
    expect(heyamaruErrors(strip, [[2, 3, 0]]).rooms).toEqual(new Set());
    expect(heyamaruErrors(strip, [[1, 3, 0]]).rooms).toEqual(new Set([0]));
    expect(heyamaruErrors(strip, [[1, 0, 0]]).rooms).toEqual(new Set());
    expect(heyamaruErrors(strip, [[2, 1, 0]]).rooms).toEqual(new Set([0]));
  });

  it("marks touching circles", () => {
    expect(heyamaruErrors(strip, [[1, 1, 0]]).cells).toEqual(new Set(["0,0", "0,1"]));
  });

  it("marks two ◎ in a line with no ○ between, not with one", () => {
    const wide: HeyamaruCanon = { width: 5, height: 1, rooms: [{ r: 0, c: 0, w: 5, h: 1, clue: null }] };
    expect(heyamaruErrors(wide, [[2, 0, 0, 3, 2]]).cells).toEqual(new Set(["0,0", "0,4"]));
    expect(heyamaruErrors(wide, [[2, 0, 1, 0, 2]]).cells).toEqual(new Set());
    const tall: HeyamaruCanon = { width: 1, height: 3, rooms: [{ r: 0, c: 0, w: 1, h: 3, clue: null }] };
    expect(heyamaruErrors(tall, [[2], [0], [2]]).cells).toEqual(new Set(["0,0", "2,0"]));
  });

  it("needs the cells without a circle connected", () => {
    expect(openCellsConnected([[0, 1, 0]])).toBe(false);
    expect(openCellsConnected([[0, 3, 0], [1, 0, 0]])).toBe(true);
    expect(validateHeyamaru(strip, [[0, 2, 0]])).toBe(false);
  });

  it("cycles unset → ○ → ◎ → dot → unset, and back", () => {
    expect([0, 1, 2, 3].map((s) => cycleState(s, 1))).toEqual([1, 2, 3, 0]);
    expect([0, 1, 2, 3].map((s) => cycleState(s, -1))).toEqual([3, 0, 1, 2]);
  });

  it("round-trips values and counts decided cells for progress", () => {
    const values = { "0,0": 2, "2,0": 3 };
    expect(toValues(fromValues(strip, values))).toEqual(values);
    expect(heyamaruProgress(strip, values)).toBeCloseTo(200 / 3);
    expect(heyamaruProgress(strip, {})).toBe(0);
    expect(heyamaruProgress(strip, { "9,9": 1 })).toBe(0);
  });
});
