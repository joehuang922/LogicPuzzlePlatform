import { describe, it, expect } from "vitest";
import { DumbbellCanon } from "../types/canon";
import example from "../../../../docs/dumbbell/board-dumbbell-example.canon.json";
import exampleSolution from "../../../../docs/dumbbell/board-dumbbell-example.solution.json";
import p1 from "../../../../docs/dumbbell/board-dumbbell-1.canon.json";
import p1Solution from "../../../../docs/dumbbell/board-dumbbell-1.solution.json";
import p2 from "../../../../docs/dumbbell/board-dumbbell-2.canon.json";
import p2Solution from "../../../../docs/dumbbell/board-dumbbell-2.solution.json";
import p3 from "../../../../docs/dumbbell/board-dumbbell-3.canon.json";
import p3Solution from "../../../../docs/dumbbell/board-dumbbell-3.solution.json";
import p4 from "../../../../docs/dumbbell/board-dumbbell-4.canon.json";
import p4Solution from "../../../../docs/dumbbell/board-dumbbell-4.solution.json";
import {
  Dumbbell,
  brokenClues,
  dumbbellAt,
  dumbbellCells,
  dumbbellFormatProblems,
  dumbbellProgress,
  dumbbellWarnings,
  emptyMarks,
  fromValues,
  placeDumbbell,
  toValues,
  validateDumbbell,
} from "./dumbbellRules";

const canon = example as DumbbellCanon;
const solved = () => exampleSolution.dumbbells.map((d) => [...d] as Dumbbell);

describe("dumbbell rules", () => {
  it("accepts every sample's solution", () => {
    const samples: [unknown, { dumbbells: number[][] }][] = [
      [example, exampleSolution],
      [p1, p1Solution],
      [p2, p2Solution],
      [p3, p3Solution],
      [p4, p4Solution],
    ];
    for (const [c, s] of samples) {
      expect(validateDumbbell(c as DumbbellCanon, s.dumbbells as Dumbbell[])).toBe(true);
    }
  });

  it("measures dumbbells", () => {
    expect(dumbbellCells([0, 0, 0, 2])).toEqual([[0, 0], [0, 1], [0, 2]]);
    expect(dumbbellCells([4, 1, 1, 1])?.length).toBe(4);
    expect(dumbbellCells([0, 0, 0, 1])).toBeNull(); // too short
    expect(dumbbellCells([0, 0, 2, 2])).toBeNull(); // diagonal
  });

  it("rejects a missing, wrong-length, overlapping, cross-room or adjacent dumbbell", () => {
    expect(validateDumbbell(canon, [])).toBe(false);
    expect(validateDumbbell(canon, solved().slice(1))).toBe(false);
    // The 3 room's dumbbell must cover 3 cells: R1C1-R1C3 is the only fit, so move the 5 one.
    const wrongLength = solved().map((d) => (d.join() === "0,4,4,4" ? ([0, 4, 3, 4] as Dumbbell) : d));
    expect(validateDumbbell(canon, wrongLength)).toBe(false);
    // An L-room dumbbell across into the middle room.
    const crossRoom = solved().map((d) => (d.join() === "1,1,4,1" ? ([2, 0, 2, 2] as Dumbbell) : d));
    expect(validateDumbbell(canon, crossRoom)).toBe(false);
    const overlap: Dumbbell[] = [...solved(), [2, 0, 2, 2]];
    expect(validateDumbbell(canon, overlap)).toBe(false);
    // Two circles side by side (a toy 1x7 board of two rooms).
    const toy = {
      cells: [[0, 0, 0, 0, 0, 0, 0]],
      grids: { h: [], v: [[0, 0, 1, 0, 0, 0]] },
    } as DumbbellCanon;
    expect(validateDumbbell(toy, [[0, 0, 0, 2], [0, 4, 0, 6]])).toBe(true);
    expect(validateDumbbell(toy, [[0, 0, 0, 2], [0, 3, 0, 5]])).toBe(false);
  });

  it("flags what the placed dumbbells already break", () => {
    const clean = brokenClues(canon, solved());
    expect(clean.rooms.size + clean.numbers.size + clean.circles.size + clean.cells.size).toBe(0);
    // The 5 room with a 4-long dumbbell: its number turns red.
    expect(brokenClues(canon, [[0, 4, 3, 4]]).numbers.has("0,3")).toBe(true);
    // Two dumbbells ending in the middle room: it holds circles of different dumbbells.
    const two = brokenClues(canon, [[1, 3, 3, 3], [2, 1, 2, 4]]);
    expect(two.rooms.size).toBeGreaterThan(0);
    expect(two.cells.has("2,3")).toBe(true);
    // Adjacent circles.
    expect(brokenClues(canon, [[0, 0, 0, 2], [1, 0, 4, 0]]).circles.has("0,0")).toBe(true);
  });

  it("places, finds and removes dumbbells", () => {
    let ds = placeDumbbell([], [0, 2, 0, 0]);
    expect(ds).toEqual([[0, 0, 0, 2]]);
    expect(placeDumbbell(ds, [0, 0, 0, 1])).toEqual(ds); // too short: no-op
    ds = placeDumbbell(ds, [0, 1, 3, 1]); // crosses the first: replaces it
    expect(ds).toEqual([[0, 1, 3, 1]]);
    expect(dumbbellAt(ds, 2, 1)).toEqual([0, 1, 3, 1]);
    expect(dumbbellAt(ds, 2, 2)).toBeNull();
  });

  it("round-trips values and computes progress over rooms", () => {
    const marks = emptyMarks(5, 5);
    marks[2][2] = 1;
    const { dumbbells, marks: back } = fromValues(5, 5, toValues(solved(), marks));
    expect(dumbbells).toEqual(solved());
    expect(back).toEqual(marks);
    // Reversed ends are normalized.
    expect(fromValues(5, 5, { "d:0,2,0,0": 1 }).dumbbells).toEqual([[0, 0, 0, 2]]);
    expect(dumbbellProgress(canon, [])).toBe(0);
    expect(dumbbellProgress(canon, [[0, 0, 0, 2]])).toBe(25);
    expect(dumbbellProgress(canon, solved())).toBe(100);
  });

  it("lists format problems and warnings", () => {
    expect(dumbbellFormatProblems(canon)).toEqual([]);
    expect(dumbbellWarnings(canon)).toEqual([]);
    const small = { ...canon, cells: canon.cells.map((row, r) => row.map((n, c) => (r === 0 && c === 0 ? 2 : n))) };
    expect(dumbbellWarnings(small).map((w) => w.message)).toEqual([
      "Number 2 at R1C1 is under 3 (a dumbbell covers 3+ cells)",
    ]);
    const tiny = { cells: [[0, 0], [0, 0]], grids: { h: [[0, 0]], v: [[1], [1]] } } as DumbbellCanon;
    expect(dumbbellWarnings(tiny).map((w) => w.message)).toEqual([
      "The room at R1C1 can't hold a dumbbell's two ends",
      "The room at R1C2 can't hold a dumbbell's two ends",
    ]);
  });
});
