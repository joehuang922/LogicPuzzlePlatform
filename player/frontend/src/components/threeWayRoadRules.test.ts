import { describe, it, expect } from "vitest";
import { ThreeWayRoadCanon } from "../types/canon";
import example from "../../../../docs/three-way-road/board-three-way-road-example.canon.json";
import exampleSolution from "../../../../docs/three-way-road/board-three-way-road-example.solution.json";
import p1 from "../../../../docs/three-way-road/board-three-way-road-1.canon.json";
import p1Solution from "../../../../docs/three-way-road/board-three-way-road-1.solution.json";
import p2 from "../../../../docs/three-way-road/board-three-way-road-2.canon.json";
import p2Solution from "../../../../docs/three-way-road/board-three-way-road-2.solution.json";
import p3 from "../../../../docs/three-way-road/board-three-way-road-3.canon.json";
import p3Solution from "../../../../docs/three-way-road/board-three-way-road-3.solution.json";
import p4 from "../../../../docs/three-way-road/board-three-way-road-4.canon.json";
import p4Solution from "../../../../docs/three-way-road/board-three-way-road-4.solution.json";
import p5 from "../../../../docs/three-way-road/board-three-way-road-5.canon.json";
import p5Solution from "../../../../docs/three-way-road/board-three-way-road-5.solution.json";
import {
  DOT,
  SHADED,
  brokenClues,
  emptyStates,
  fromValues,
  threeWayRoadFormatProblems,
  threeWayRoadProgress,
  threeWayRoadWarnings,
  toValues,
  validateThreeWayRoad,
  whitesConnected,
} from "./threeWayRoadRules";

const canon = example as unknown as ThreeWayRoadCanon;
const solved = () => exampleSolution.cells.map((row) => [...row]);

describe("three-way road rules", () => {
  it("accepts every sample's solution", () => {
    const samples: [unknown, { cells: number[][] }][] = [
      [example, exampleSolution],
      [p1, p1Solution],
      [p2, p2Solution],
      [p3, p3Solution],
      [p4, p4Solution],
      [p5, p5Solution],
    ];
    for (const [c, s] of samples) expect(validateThreeWayRoad(c as ThreeWayRoadCanon, s.cells)).toBe(true);
  });

  it("counts dotted cells as white", () => {
    const dotted = solved().map((row) => row.map((v) => (v === SHADED ? SHADED : DOT)));
    expect(validateThreeWayRoad(canon, dotted)).toBe(true);
  });

  it("rejects an empty board, a shaded triangle, a wrong degree, a split road and a wrong circle", () => {
    expect(validateThreeWayRoad(canon, emptyStates(canon))).toBe(false);
    const tri = solved();
    tri[2][0] = SHADED;
    expect(validateThreeWayRoad(canon, tri)).toBe(false);
    // Shading R1C3 gives R1C2 one white neighbour and R1C4 one.
    const degree = solved();
    degree[0][2] = SHADED;
    expect(validateThreeWayRoad(canon, degree)).toBe(false);
    const split = [
      [0, 1, 0],
      [0, 1, 0],
    ];
    expect(whitesConnected({ width: 3, height: 2, triangles: [], circles: [] }, split)).toBe(false);
    // The black circle at R2C2|R2C3 with R2C2 white.
    const circle = solved();
    circle[1][1] = 0;
    expect(validateThreeWayRoad(canon, circle)).toBe(false);
  });

  it("flags what the decided cells already break", () => {
    expect(brokenClues(canon, emptyStates(canon)).circles.size).toBe(0);
    expect(brokenClues(canon, emptyStates(canon)).cells.size).toBe(0);
    const ok = brokenClues(canon, solved().map((row) => row.map((v) => (v === SHADED ? SHADED : DOT))));
    expect(ok.circles.size + ok.cells.size).toBe(0);
    // Black circle (index 1) on R2C2|R2C3: one dot leaves it no majority.
    const circle = emptyStates(canon);
    circle[1][1] = DOT;
    expect(brokenClues(canon, circle).circles.has(1)).toBe(true);
    // The ▽ at R3C3 with four white neighbours.
    const four = emptyStates(canon);
    four[1][2] = DOT;
    four[3][2] = DOT;
    four[2][1] = DOT;
    four[2][3] = DOT;
    expect(brokenClues(canon, four).cells.has("2,2")).toBe(true);
    // A dot boxed in by shaded cells can't reach 2 white neighbours.
    const boxed = emptyStates(canon);
    boxed[0][0] = DOT;
    boxed[0][1] = SHADED;
    boxed[1][0] = SHADED;
    expect(brokenClues(canon, boxed).cells.has("0,0")).toBe(true);
    // A shaded ▽, and a 2x2 of dots.
    const shadedTri = emptyStates(canon);
    shadedTri[2][0] = SHADED;
    expect(brokenClues(canon, shadedTri).cells.has("2,0")).toBe(true);
    const block = emptyStates(canon);
    block[3][3] = DOT;
    block[3][4] = DOT;
    block[4][3] = DOT;
    block[4][4] = DOT;
    expect(brokenClues(canon, block).cells.has("4,4")).toBe(true);
  });

  it("round-trips values and computes progress over non-triangle cells", () => {
    const states: number[][] = solved().map((row) => row.map((v) => (v === SHADED ? SHADED : DOT)));
    states[2][0] = 0;
    states[2][2] = 0;
    expect(fromValues(canon, toValues(states))).toEqual(states);
    expect(threeWayRoadProgress(canon, emptyStates(canon))).toBe(0);
    expect(threeWayRoadProgress(canon, states)).toBe(100);
    const half = emptyStates(canon);
    half[0][0] = SHADED;
    expect(threeWayRoadProgress(canon, half)).toBeCloseTo(100 / 23);
  });

  it("lists format problems and warnings", () => {
    expect(threeWayRoadFormatProblems(canon)).toEqual([]);
    expect(threeWayRoadWarnings(canon)).toEqual([]);
    const bad = {
      ...canon,
      triangles: [...canon.triangles, [2, 0], [5, 1]],
      circles: [...canon.circles, { dr: 1, dc: 1, color: 0 }, { dr: 3, dc: 4, color: 2 }, { dr: 10, dc: 2, color: 0 }],
    } as ThreeWayRoadCanon;
    expect(threeWayRoadFormatProblems(bad).map((p) => p.message)).toEqual([
      "Two triangles at R3C1",
      "Triangle at R6C2 is outside the grid",
      "Circle at (1,1) is at a cell centre",
      "Two circles at (3,4)",
      "Circle at (10,2) is outside the grid",
    ]);
    expect(threeWayRoadWarnings({ ...canon, triangles: [], circles: [] }).map((w) => w.message)).toEqual(["No clues"]);
    expect(threeWayRoadWarnings({ ...canon, triangles: [[4, 4]] }).map((w) => w.message)).toEqual([
      "Triangle at R5C5 is in a corner (it can never have 3 white neighbours)",
    ]);
  });
});
