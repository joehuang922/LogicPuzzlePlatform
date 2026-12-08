import { describe, expect, it } from "vitest";
import ex from "../../../../docs/nikuzuke/example.canon.json";
import exSolution from "../../../../docs/nikuzuke/example.solution.json";
import p1 from "../../../../docs/nikuzuke/board-nikuzuke-1.canon.json";
import p1Solution from "../../../../docs/nikuzuke/board-nikuzuke-1.solution.json";
import p2 from "../../../../docs/nikuzuke/board-nikuzuke-2.canon.json";
import p2Solution from "../../../../docs/nikuzuke/board-nikuzuke-2.solution.json";
import { NikuzukeCanon } from "../types/canon";
import {
  Walls,
  blockIds,
  brokenCells,
  crossingsOf,
  emptyWalls,
  fromValues,
  nikuzukeFormatProblems,
  nikuzukeProgress,
  nikuzukeWarnings,
  segmentsOf,
  segmentsToPaths,
  toValues,
  toggleSegment,
  validateNikuzuke,
} from "./nikuzukeRules";

const samples: [string, NikuzukeCanon, Walls][] = [
  ["example", ex as NikuzukeCanon, exSolution.grids],
  ["puzzle 1", p1 as NikuzukeCanon, p1Solution.grids],
  ["puzzle 2", p2 as NikuzukeCanon, p2Solution.grids],
];

const clone = (w: Walls): Walls => ({ h: w.h.map((r) => [...r]), v: w.v.map((r) => [...r]) });

describe("nikuzuke samples", () => {
  it.each(samples)("%s: clean canon, solution solves it", (_, canon, solution) => {
    expect(nikuzukeFormatProblems(canon)).toEqual([]);
    expect(nikuzukeWarnings(canon)).toEqual([]);
    expect(validateNikuzuke(canon, solution)).toBe(true);
    expect(nikuzukeProgress(canon, solution)).toBe(100);
    expect(brokenCells(canon, solution).size).toBe(0);
  });

  it.each(samples)("%s: values round-trip", (_, canon, solution) => {
    expect(fromValues(canon, toValues(solution))).toEqual(solution);
  });

  it.each(samples)("%s: canon paths are the normal form", (_, canon) => {
    expect(segmentsToPaths(segmentsOf(canon))).toEqual(canon.skeletons);
  });

  it.each(samples)("%s: one missing border breaks it", (_, canon, solution) => {
    const w = clone(solution);
    const r = w.v.findIndex((row) => row.includes(1));
    w.v[r][w.v[r].indexOf(1)] = 0;
    expect(validateNikuzuke(canon, w)).toBe(false);
  });
});

describe("blocks", () => {
  const canon = ex as NikuzukeCanon;

  it("joins cells along a diagonal skeleton through walled-off corners", () => {
    const ids = blockIds(canon, exSolution.grids);
    // The 4's block: (0,1), (1,2), (2,3) along the skeleton, then (3,3) below.
    expect(ids[0][1]).toBe(ids[1][2]);
    expect(ids[1][2]).toBe(ids[2][3]);
    expect(ids[2][3]).toBe(ids[3][3]);
    expect(ids[0][1]).not.toBe(ids[1][1]);
  });

  it("finds the example's crossing", () => {
    expect(crossingsOf(segmentsOf(canon))).toHaveLength(1);
  });

  it("an empty board is one block and scores 0", () => {
    const w = emptyWalls(4, 4);
    expect(validateNikuzuke(canon, w)).toBe(false);
    expect(nikuzukeProgress(canon, w)).toBe(0);
    expect(brokenCells(canon, w).size).toBe(0);
  });

  it("a stray border inside a valid block makes it invalid", () => {
    const w = clone(exSolution.grids);
    // (3,0)-(3,1) are in the 7's block, joined by the horizontal skeleton.
    w.v[3][0] = 1;
    expect(validateNikuzuke(canon, w)).toBe(false);
    expect(brokenCells(canon, w).has("3,0")).toBe(true);
  });

  it("errors flag settled blocks only", () => {
    const w = emptyWalls(4, 4);
    // Wall off (0,0) alone: a 1-cell block holding the clue 2.
    w.h[0][0] = 1;
    w.v[0][0] = 1;
    const broken = brokenCells(canon, w);
    expect([...broken]).toEqual(["0,0"]);
    expect(nikuzukeProgress(canon, w)).toBe(0);
  });

  it("a block holding both segments of a crossing is broken", () => {
    const tiny: NikuzukeCanon = { cells: [[4, 0], [0, 0]], skeletons: [[[0, 0], [1, 1]], [[0, 1], [1, 0]]] };
    expect(validateNikuzuke(tiny, emptyWalls(2, 2))).toBe(false);
    expect(brokenCells(tiny, emptyWalls(2, 2)).size).toBe(4);
  });
});

describe("format", () => {
  const base = (skeletons: [number, number][][], cells = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]): NikuzukeCanon => ({ cells, skeletons });

  it("flags jumps, short paths, off-board cells and repeats", () => {
    expect(nikuzukeFormatProblems(base([[[0, 0], [2, 2]]]))[0].message).toMatch(/jumps/);
    expect(nikuzukeFormatProblems(base([[[0, 0]]]))[0].message).toMatch(/fewer than two/);
    expect(nikuzukeFormatProblems(base([[[0, 2], [0, 3]]]))[0].message).toMatch(/leaves the board/);
    expect(nikuzukeFormatProblems(base([[[0, 0], [0, 1]], [[0, 1], [0, 0]]]))[0].message).toMatch(/twice/);
  });

  it("flags a skeleton crossing itself", () => {
    const p = nikuzukeFormatProblems(base([[[0, 0], [1, 1], [1, 0], [0, 1]]]));
    expect(p.map((x) => x.message)).toEqual([expect.stringMatching(/crosses itself/)]);
  });

  it("flags a skeleton through two clues, also via shared cells", () => {
    const p = nikuzukeFormatProblems(base([[[0, 0], [0, 1]], [[0, 1], [1, 2]]], [[2, 0, 0], [0, 0, 3], [0, 0, 4]]));
    expect(p.map((x) => x.message)).toEqual([expect.stringMatching(/passes through 2 clues/)]);
  });

  it("warns on no clues, a wrong sum and a clue smaller than its skeleton", () => {
    expect(nikuzukeWarnings(base([])).map((w) => w.message)).toEqual(["No clues"]);
    const small = nikuzukeWarnings(base([[[0, 0], [1, 1], [1, 2]]], [[2, 0, 0], [0, 0, 0], [0, 0, 7]]));
    expect(small.map((x) => x.message)).toEqual(["R1C1: 2 is smaller than its skeleton's 3 cells"]);
    const sum = nikuzukeWarnings(base([], [[2, 0, 0], [0, 0, 0], [0, 0, 5]]));
    expect(sum.map((x) => x.message)).toEqual(["The clues add up to 7, not the 9 cells of the board"]);
  });
});

describe("segments", () => {
  it("toggles a segment on and off", () => {
    const c: NikuzukeCanon = { cells: [[0, 0], [0, 0]], skeletons: [] };
    const on = toggleSegment(c, [1, 0], [0, 1]);
    expect(on.skeletons).toEqual([[[0, 1], [1, 0]]]);
    const two = toggleSegment(on, [1, 1], [1, 0]);
    expect(two.skeletons).toEqual([[[0, 1], [1, 0], [1, 1]]]);
    expect(toggleSegment(toggleSegment(two, [0, 1], [1, 0]), [1, 0], [1, 1]).skeletons).toEqual([]);
  });

  it("writes a branching skeleton as two paths", () => {
    const paths = segmentsToPaths([
      [[0, 0], [0, 1]],
      [[0, 1], [0, 2]],
      [[0, 1], [1, 1]],
    ]);
    expect(paths).toEqual([[[0, 0], [0, 1], [0, 2]], [[0, 1], [1, 1]]]);
  });
});
