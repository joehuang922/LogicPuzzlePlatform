import { describe, expect, it } from "vitest";
import ex from "../../../../docs/balloon-box/balloon-box-example.canon.json";
import exSolution from "../../../../docs/balloon-box/balloon-box-example.solution.json";
import b1 from "../../../../docs/balloon-box/balloon-box-board-1.canon.json";
import b1Solution from "../../../../docs/balloon-box/balloon-box-board-1.solution.json";
import b2 from "../../../../docs/balloon-box/balloon-box-board-2.canon.json";
import b2Solution from "../../../../docs/balloon-box/balloon-box-board-2.solution.json";
import b3 from "../../../../docs/balloon-box/balloon-box-board-3.canon.json";
import b3Solution from "../../../../docs/balloon-box/balloon-box-board-3.solution.json";
import b4 from "../../../../docs/balloon-box/balloon-box-board-4.canon.json";
import b4Solution from "../../../../docs/balloon-box/balloon-box-board-4.solution.json";
import { BalloonBoxCanon } from "../types/canon";
import {
  BalloonState,
  answerToValues,
  balloonBoxFormatProblems,
  balloonBoxProgress,
  balloonBoxWarnings,
  balloonsOf,
  brokenParts,
  cloneState,
  emptyState,
  fromValues,
  toAnswer,
  toValues,
  traceFrom,
  validateBalloonBox,
} from "./balloonBoxRules";

const canon = ex as BalloonBoxCanon;
const solved: BalloonState = { lines: exSolution.lines, walls: exSolution.walls };

describe("balloon box rules", () => {
  it("accepts the example's printed answer", () => {
    expect(validateBalloonBox(canon, solved)).toBe(true);
    expect(balloonBoxProgress(canon, solved)).toBe(100);
  });

  it.each([
    ["puzzle 1", b1, b1Solution],
    ["puzzle 2", b2, b2Solution],
    ["puzzle 3", b3, b3Solution],
    ["puzzle 4", b4, b4Solution],
  ])("accepts %s's solution (unique by CP-SAT)", (_name, board, sol) => {
    const c = board as BalloonBoxCanon;
    const s: BalloonState = { lines: sol.lines, walls: sol.walls };
    expect(balloonBoxFormatProblems(c)).toEqual([]);
    expect(balloonBoxWarnings(c)).toEqual([]);
    expect(validateBalloonBox(c, s)).toBe(true);
    expect(balloonBoxProgress(c, s)).toBe(100);
    expect(brokenParts(c, s)).toEqual({ cells: new Set(), numbers: new Set(), balloons: new Set() });
  });

  it("round-trips player values and the answer", () => {
    const values = toValues(solved);
    expect(values["h:0,0"]).toBe(1);
    expect(values["wv:0,3"]).toBe(1);
    expect(fromValues(canon, values)).toEqual(solved);
    expect(toAnswer(canon, values)).toEqual({ lines: solved.lines, walls: solved.walls });
    expect(answerToValues(toAnswer(canon, values))).toEqual(values);
  });

  it("splits grey areas by walls", () => {
    const b = balloonsOf(canon, solved.walls);
    const sizes = b.cells.map((m) => m.length).sort();
    expect(sizes).toEqual([1, 2, 3, 4]);
    expect(b.rect.every(Boolean)).toBe(true);
    const unsplit = balloonsOf(canon, emptyState(5, 5).walls);
    expect(unsplit.cells.map((m) => m.length).sort()).toEqual([1, 4, 5]);
    expect(unsplit.rect).toContain(false);
  });

  it("traces a string to its balloon", () => {
    const t = traceFrom(canon, solved, 3, 2)!;
    expect(t.end).toEqual([2, 4]);
    expect(t.path).toEqual([[3, 3], [2, 3], [2, 4]]);
  });

  it("rejects a missing wall, a short string and a stray loop", () => {
    const noWall = cloneState(solved);
    noWall.walls.v[0][3] = 0;
    expect(validateBalloonBox(canon, noWall)).toBe(false);

    const short = cloneState(solved);
    short.lines.v[3][4] = 0; // 4's string no longer leaves its number
    expect(validateBalloonBox(canon, short)).toBe(false);
    expect(balloonBoxProgress(canon, short)).toBeLessThan(100);

    // A wall inside a balloon that doesn't split it.
    const inner = cloneState(solved);
    inner.walls.h[3][0] = 1;
    expect(validateBalloonBox(canon, inner)).toBe(false);
  });

  it("scores progress by finished sets", () => {
    expect(balloonBoxProgress(canon, emptyState(5, 5))).toBe(0);
    const one = emptyState(5, 5);
    one.lines.h[1][1] = 1; // 1 -> (1,1), a 1-cell balloon
    // (1,2) white + (1,1) grey balloon = 2 of 25 cells
    expect(balloonBoxProgress(canon, one)).toBe(8);
  });

  it("flags broken parts", () => {
    const s = emptyState(5, 5);
    expect(brokenParts(canon, s).numbers.size).toBe(0);
    // 3 -> (3,3) -> (2,3) -> (2,4): without walls the top-right grey area is 5 cells and
    // not a rectangle.
    s.lines.h[3][2] = 1;
    s.lines.v[2][3] = 1;
    s.lines.h[2][3] = 1;
    const b = brokenParts(canon, s);
    expect(b.numbers.has("3,2")).toBe(true);
    expect(b.balloons.size).toBe(1);
    // A segment joining two grey cells.
    const g = emptyState(5, 5);
    g.lines.v[3][0] = 1;
    expect(brokenParts(canon, g).cells).toEqual(new Set(["3,0", "4,0"]));
  });

  it("lists format problems and warnings", () => {
    expect(balloonBoxFormatProblems(canon)).toEqual([]);
    expect(balloonBoxWarnings(canon)).toEqual([]);
    expect(balloonBoxFormatProblems({ cells: [[0, 0], [0]] }).length).toBe(1);
    expect(balloonBoxFormatProblems({ cells: [[-2]] }).length).toBe(1);
    const w = balloonBoxWarnings({ cells: [[0, 9], [-1, -1]] }).map((p) => p.message);
    expect(w.some((m) => m.includes("add up"))).toBe(true);
    expect(w.some((m) => m.includes("largest"))).toBe(true);
    expect(balloonBoxWarnings({ cells: [[0]] }).map((p) => p.message)).toEqual(["No numbers", "No grey cells"]);
  });
});
