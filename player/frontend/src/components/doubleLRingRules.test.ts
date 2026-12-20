import { describe, it, expect } from "vitest";
import { Edges, satisfiedArrows } from "./lRingRules";
import { doubleLRingErrors, traceStrands, validateDoubleLRing } from "./doubleLRingRules";

// Double L-Ring (type 68): each board's unique solution, found with CP-SAT.
const BOARDS: { name: string; cells: number[][]; answer: Edges }[] = [
  {
    name: "the rule sheet example",
    cells: [[0, 0, 0, 3, 0], [0, 0, 3, 0, 0], [0, 0, 0, 0, 0], [1, 0, 0, 0, 0], [0, 2, 0, 0, 1]],
    answer: {"h": [[1, 0, 0, 1], [0, 1, 0, 0], [0, 1, 1, 0], [1, 1, 0, 0], [0, 1, 1, 1]], "v": [[1, 1, 0, 1, 1], [1, 0, 1, 1, 1], [1, 1, 1, 0, 1], [0, 1, 0, 0, 1]]},
  },
  {
    name: "puzzle 1",
    cells: [[0, 0, 0, 4, 0, 0, 0, 3], [0, 3, 0, 0, 4, 0, 0, 0], [0, 0, 4, 0, 0, 0, 0, 0], [0, 0, 4, 0, 0, 0, 0, 3], [2, 0, 0, 0, 0, 0, 0, 0], [0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 2, 0, 0, 0], [0, 0, 0, 1, 0, 0, 0, 1]],
    answer: {"h": [[1, 1, 1, 0, 0, 0, 1], [0, 1, 1, 1, 0, 1, 0], [1, 1, 0, 1, 1, 0, 1], [1, 1, 0, 0, 1, 1, 1], [1, 1, 0, 1, 1, 1, 0], [0, 1, 1, 1, 1, 1, 0], [0, 1, 0, 0, 1, 1, 0], [0, 1, 1, 0, 1, 1, 1]], "v": [[1, 0, 0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1, 0, 1], [0, 1, 1, 0, 1, 0, 1, 0], [1, 1, 0, 0, 0, 0, 1, 1], [0, 1, 1, 1, 0, 0, 0, 1], [0, 0, 1, 1, 0, 0, 1, 1], [0, 1, 0, 1, 1, 0, 0, 1]]},
  },
  {
    name: "puzzle 2",
    cells: [[0, 0, 0, 0, 0, 0, 0, 0], [0, 2, 0, 0, 4, 0, 0, 3], [0, 0, 0, 2, 0, 0, 0, 0], [0, 0, 0, 4, 0, 1, 0, 0], [0, 3, 0, 4, 0, 0, 0, 1], [0, 0, 1, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 4, 0], [0, 0, 0, 0, 0, 1, 0, 0]],
    answer: {"h": [[1, 1, 1, 0, 0, 0, 0], [0, 1, 1, 1, 0, 1, 1], [1, 1, 0, 1, 1, 1, 0], [0, 1, 1, 0, 1, 0, 0], [0, 1, 1, 0, 0, 1, 1], [0, 0, 1, 1, 0, 0, 1], [0, 0, 1, 0, 1, 1, 0], [0, 1, 0, 1, 1, 0, 1]], "v": [[1, 0, 0, 1, 0, 0, 0, 0], [1, 1, 0, 1, 1, 1, 0, 1], [0, 1, 1, 0, 1, 1, 1, 1], [0, 0, 1, 1, 0, 0, 1, 1], [0, 1, 1, 0, 0, 1, 1, 0], [0, 1, 0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 0, 1, 1, 1]]},
  },
];

const copy = (e: Edges): Edges => ({ h: e.h.map((r) => [...r]), v: e.v.map((r) => [...r]) });
const arrows = (cells: number[][]) => cells.flat().filter((x) => x > 0).length;

/** Edges of closed rectangles given as [top, left, bottom, right] cell corners. */
function rects(rows: number, cols: number, list: [number, number, number, number][]): Edges {
  const e: Edges = {
    h: Array.from({ length: rows }, () => Array(cols - 1).fill(0)),
    v: Array.from({ length: rows - 1 }, () => Array(cols).fill(0)),
  };
  for (const [t, l, b, r] of list) {
    for (let c = l; c < r; c++) { e.h[t][c] = 1; e.h[b][c] = 1; }
    for (let rr = t; rr < b; rr++) { e.v[rr][l] = 1; e.v[rr][r] = 1; }
  }
  return e;
}

describe("Double L-Ring rules", () => {
  for (const b of BOARDS) {
    it(`accepts the solution of ${b.name}`, () => {
      expect(validateDoubleLRing(b.cells, b.answer)).toBe(true);
      expect(satisfiedArrows(b.cells, b.answer)).toBe(arrows(b.cells));
      const strands = traceStrands(b.answer, b.cells.length, b.cells[0].length);
      expect(strands).toHaveLength(2);
      expect(strands.every((s) => s.closed && !s.selfCrossing)).toBe(true);
      const errors = doubleLRingErrors(b.cells, b.answer);
      expect(errors.badCells).toEqual([]);
      expect(errors.badSegments.size).toBe(0);
    });

    it(`rejects ${b.name} with a segment missing`, () => {
      const e = copy(b.answer);
      const r = e.h.findIndex((row) => row.includes(1));
      e.h[r][e.h[r].indexOf(1)] = 0;
      expect(validateDoubleLRing(b.cells, e)).toBe(false);
    });
  }

  it("the example's arm runs straight through a crossing", () => {
    // R4C1's up arrow: up arm 3, right arm 2 through the crossing at R4C2.
    const b = BOARDS[0];
    expect(satisfiedArrows(b.cells, b.answer)).toBe(5);
  });

  const blank = (rows: number, cols: number) => Array.from({ length: rows }, () => Array(cols).fill(0));

  it("accepts two crossing rectangles but not one or three loops", () => {
    const cells = blank(5, 5);
    expect(validateDoubleLRing(cells, rects(5, 5, [[0, 0, 2, 2], [1, 1, 3, 3]]))).toBe(true);
    expect(validateDoubleLRing(cells, rects(5, 5, [[0, 0, 2, 2]]))).toBe(false);
    const three = rects(5, 5, [[0, 0, 1, 1], [0, 3, 1, 4], [3, 0, 4, 1]]);
    expect(validateDoubleLRing(cells, three)).toBe(false);
    expect(doubleLRingErrors(cells, three).badSegments.size).toBe(12);
  });

  it("rejects a loop that crosses itself", () => {
    // A figure-eight-like loop through one crossing at (1, 1), plus a separate loop.
    const e = rects(5, 5, [[3, 3, 4, 4]]);
    // (0,1)-(1,1)-(2,1) vertical, (1,0)-(1,1)-(1,2) horizontal, closed via corners.
    e.v[0][1] = 1; e.v[1][1] = 1; e.h[1][0] = 1; e.h[1][1] = 1;
    // Join top end (0,1) to right end (1,2): (0,1)-(0,2)-(1,2).
    e.h[0][1] = 1; e.v[0][2] = 1;
    // Join bottom end (2,1) to left end (1,0): (2,1)-(2,0)-(1,0).
    e.h[2][0] = 1; e.v[1][0] = 1;
    const cells = blank(5, 5);
    const strands = traceStrands(e, 5, 5);
    expect(strands.find((s) => s.selfCrossing)?.closed).toBe(true);
    expect(validateDoubleLRing(cells, e)).toBe(false);
    expect(doubleLRingErrors(cells, e).badSegments.size).toBe(8);
  });

  it("marks a cell with three segments", () => {
    const e = rects(4, 4, [[0, 0, 2, 2]]);
    e.h[1][0] = 1;
    expect(doubleLRingErrors(blank(4, 4), e).badCells).toEqual([[1, 0]]);
  });
});
