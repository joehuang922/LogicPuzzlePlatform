import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { OreDangoCanon } from "../types/canon";
import {
  BLACK,
  DOT,
  cycleState,
  cyclePoint,
  emptyBoard,
  fromValues,
  oreDangoErrors,
  oreDangoFormatProblems,
  oreDangoProgress,
  oreDangoWarnings,
  resize,
  sequencesOf,
  skewersOf,
  toValues,
  toggleLink,
  validateOreDango,
} from "./oreDangoRules";

const doc = (name: string) => JSON.parse(readFileSync(join(__dirname, `../../../../docs/ore-dango/${name}.json`), "utf8"));
const SAMPLES = ["board-ore-dango-1", "board-ore-dango-2", "board-ore-dango-3", "board-ore-dango-4"];

// 1x4 row of circles: a skewer of the first three with a 1 on its end, the last alone.
const strip: OreDangoCanon = {
  circles: [[1, 1, 1, 1]],
  clues: [[1, -1, -1, -1]],
  links: [[0, 0, 0, 1], [0, 1, 0, 2]],
};

describe("ore dango rules", () => {
  it("accepts every sample and solves it with its stored solution", () => {
    for (const name of SAMPLES) {
      const canon = doc(`${name}.canon`) as OreDangoCanon;
      expect(oreDangoFormatProblems(canon)).toEqual([]);
      expect(oreDangoWarnings(canon)).toEqual([]);
      const { states } = doc(`${name}.solution`);
      expect(validateOreDango(canon, states)).toBe(true);
      expect(oreDangoErrors(canon, states).clues.size).toBe(0);
      // Dots are white too.
      const dotted = states.map((row: number[], r: number) => row.map((s, c) => (s === 0 && canon.circles[r][c] ? DOT : s)));
      expect(validateOreDango(canon, dotted)).toBe(true);
      expect(oreDangoErrors(canon, dotted).cells.size).toBe(0);
    }
  });

  it("rejects a wrong count and three alike in a row", () => {
    // Skewer count 1 is right, but the row has three whites (R1C2..R1C4).
    expect(validateOreDango(strip, [[1, 0, 0, 0]])).toBe(false);
    expect(validateOreDango(strip, [[1, 0, 0, 1]])).toBe(true);
    expect(validateOreDango(strip, [[1, 1, 0, 1]])).toBe(false); // skewer has 2
  });

  it("walks skewers from their reading-order end and rows/columns past empty points", () => {
    const canon: OreDangoCanon = {
      circles: [[1, 0, 1], [0, 1, 0], [1, 0, 1]],
      clues: [[-1, -1, -1], [-1, -1, -1], [-1, -1, -1]],
      links: [[0, 2, 1, 1], [1, 1, 2, 0]],
    };
    expect(skewersOf(canon)).toEqual([[[0, 0]], [[0, 2], [1, 1], [2, 0]], [[2, 2]]]);
    const seqs = sequencesOf(canon);
    expect(seqs).toContainEqual([[0, 0], [0, 2]]);
    expect(seqs).toContainEqual([[0, 2], [2, 2]]);
  });

  it("marks errors: a number exceeded or unreachable, three blacks or dots", () => {
    expect([...oreDangoErrors(strip, [[1, 1, 0, 0]]).clues]).toEqual(["0,0"]);
    expect(oreDangoErrors(strip, [[DOT, 0, DOT, 0]]).clues.size).toBe(0); // R1C2 still open
    expect([...oreDangoErrors(strip, [[DOT, DOT, DOT, 0]]).clues]).toEqual(["0,0"]);
    expect([...oreDangoErrors(strip, [[DOT, DOT, DOT, 0]]).cells].sort()).toEqual(["0,0", "0,1", "0,2"]);
    expect([...oreDangoErrors(strip, [[0, BLACK, BLACK, BLACK]]).cells].sort()).toEqual(["0,1", "0,2", "0,3"]);
  });

  it("round-trips values keyed col,row and counts progress over circles", () => {
    const canon: OreDangoCanon = { circles: [[1, 0], [1, 1]], clues: [[-1, -1], [-1, -1]], links: [] };
    const states = fromValues(canon, { "0,0": BLACK, "1,0": BLACK, "1,1": DOT });
    expect(states).toEqual([[1, 0], [0, 2]]); // the empty point takes no value
    expect(toValues(states)).toEqual({ "0,0": 1, "1,1": 2 });
    expect(oreDangoProgress(canon, { "0,0": 1, "1,1": 2 })).toBeCloseTo((2 / 3) * 100);
    expect(cycleState(0, 1)).toBe(BLACK);
    expect(cycleState(BLACK, 1)).toBe(DOT);
    expect(cycleState(DOT, 1)).toBe(0);
    expect(cycleState(0, -1)).toBe(DOT);
  });
});

describe("ore dango format problems", () => {
  const board = (links: number[][]) => ({ ...emptyBoard(3, 3), links });

  it("flags crooked, through-circle, doubled and overlapping lines", () => {
    expect(oreDangoFormatProblems(board([[0, 0, 1, 2]]))[0].message).toMatch(/45°/);
    expect(oreDangoFormatProblems(board([[0, 0, 0, 2]]))[0].message).toMatch(/passes through the circle at R1C2/);
    expect(oreDangoFormatProblems(board([[0, 0, 0, 1], [0, 0, 0, 1]]))[0].message).toMatch(/drawn twice/);
    const gap = { ...board([[0, 0, 0, 2], [0, 2, 0, 0]]), circles: [[1, 0, 1], [1, 1, 1], [1, 1, 1]] };
    expect(oreDangoFormatProblems(gap)[0].message).toMatch(/drawn twice/);
    expect(oreDangoFormatProblems(board([[0, 0, 0, 5]]))[0].message).toMatch(/leaves the board/);
  });

  it("flags branches, loops, a number off a circle and two numbers on a skewer", () => {
    expect(oreDangoFormatProblems(board([[0, 1, 1, 1], [1, 0, 1, 1], [1, 1, 1, 2]]))[0].message).toMatch(/can't branch/);
    expect(oreDangoFormatProblems(board([[0, 0, 0, 1], [0, 1, 1, 1], [0, 0, 1, 1]]))[0].message).toMatch(/loop/);
    const off = { ...board([]), circles: [[0, 1, 1], [1, 1, 1], [1, 1, 1]], clues: [[2, -1, -1], [-1, -1, -1], [-1, -1, -1]] };
    expect(oreDangoFormatProblems(off)[0].cells).toEqual([[0, 0]]);
    const two = { ...board([[0, 0, 0, 1]]), clues: [[1, 2, -1], [-1, -1, -1], [-1, -1, -1]] };
    expect(oreDangoFormatProblems(two)[0].message).toMatch(/different numbers/);
  });

  it("warns about no numbers and a number larger than its skewer", () => {
    expect(oreDangoWarnings(board([])).map((w) => w.message)).toEqual(["No numbers"]);
    const big = { ...board([[0, 0, 0, 1]]), clues: [[3, -1, -1], [-1, -1, -1], [-1, -1, -1]] };
    expect(oreDangoWarnings(big)[0].message).toMatch(/more than its skewer's 2 circles/);
  });
});

describe("ore dango lines bending on an empty point", () => {
  // R1C1 down-right to the empty R2C2, then up to R1C3, under the circle R1C2.
  const bent: OreDangoCanon = {
    circles: [[1, 1, 1], [1, 0, 1]], clues: [[1, -1, -1], [-1, -1, -1]], links: [[0, 0, 1, 1], [0, 2, 1, 1]],
  };

  it("is one skewer of its circles", () => {
    expect(oreDangoFormatProblems(bent)).toEqual([]);
    expect(oreDangoWarnings(bent)).toEqual([]);
    expect(skewersOf(bent)).toEqual([[[0, 0], [0, 2]], [[0, 1]], [[1, 0]], [[1, 2]]]);
    expect(validateOreDango(bent, [[1, 0, 0], [0, 0, 0]])).toBe(true);
    expect(validateOreDango(bent, [[1, 0, 1], [0, 0, 0]])).toBe(false); // the skewer has 2
  });

  it("is drawn segment by segment, a loose end or a branch flagged on the way", () => {
    const start = { ...bent, links: [] };
    const half = toggleLink(start, [0, 0], [1, 1]);
    expect(oreDangoFormatProblems(half)).toEqual([
      { message: "The line to the empty point R2C2 stops there (it must go on to a circle)", cells: [[1, 1]] },
    ]);
    const whole = toggleLink(half, [1, 1], [0, 2]);
    expect(whole).toEqual(bent);
    expect(oreDangoFormatProblems(toggleLink(whole, [1, 1], [1, 2]))[0].message).toMatch(/empty point at R2C2 has 3 lines/);
    expect(oreDangoFormatProblems(toggleLink(toggleLink(whole, [0, 0], [0, 1]), [0, 1], [0, 2]))[0].message).toMatch(/loop/);
  });
});

describe("ore dango editing", () => {
  it("cycles a point empty → circle → 0..9 → empty, dropping its lines", () => {
    let canon = toggleLink(emptyBoard(1, 2), [0, 0], [0, 1]);
    expect(canon.links).toEqual([[0, 0, 0, 1]]);
    for (let n = 0; n <= 9; n++) {
      canon = cyclePoint(canon, 0, 0);
      expect(canon.clues[0][0]).toBe(n);
    }
    canon = cyclePoint(canon, 0, 0);
    expect(canon.circles[0][0]).toBe(0);
    expect(canon.clues[0][0]).toBe(-1);
    expect(canon.links).toEqual([]);
    canon = cyclePoint(canon, 0, 0);
    expect(canon.circles[0][0]).toBe(1);
  });

  it("toggles straight lines only, normalized and sorted", () => {
    let canon = emptyBoard(3, 3);
    canon = toggleLink(canon, [2, 2], [0, 0]);
    canon = toggleLink(canon, [1, 0], [0, 1]);
    expect(canon.links).toEqual([[0, 0, 2, 2], [0, 1, 1, 0]]);
    expect(toggleLink(canon, [0, 0], [1, 2])).toBe(canon); // not straight
    expect(toggleLink(canon, [0, 0], [2, 2]).links).toEqual([[0, 1, 1, 0]]);
  });

  it("resizes from the top-left, dropping lines that no longer fit", () => {
    const canon = toggleLink(emptyBoard(3, 3), [0, 0], [2, 2]);
    const small = resize(canon, 2, 3);
    expect(small.circles.length).toBe(2);
    expect(small.links).toEqual([]);
    expect(resize(small, 2, 4).circles[0]).toEqual([1, 1, 1, 1]);
  });
});
