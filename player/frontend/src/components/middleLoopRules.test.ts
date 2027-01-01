import { describe, it, expect } from "vitest";
import { MiddleLoopCanon } from "../types/canon";
import p1 from "../../../../docs/middle-loop/board-middle-loop-1.canon.json";
import p1Solution from "../../../../docs/middle-loop/board-middle-loop-1.solution.json";
import p2 from "../../../../docs/middle-loop/board-middle-loop-2.canon.json";
import p2Solution from "../../../../docs/middle-loop/board-middle-loop-2.solution.json";
import p3 from "../../../../docs/middle-loop/board-middle-loop-3.canon.json";
import p3Solution from "../../../../docs/middle-loop/board-middle-loop-3.solution.json";
import {
  CROSS,
  DOT,
  brokenClues,
  fromValues,
  middleLoopFormatProblems,
  middleLoopProgress,
  nearestDotPlace,
  resize,
  toValues,
  toggleDot,
  validateMiddleLoop,
} from "./middleLoopRules";
import { degrees } from "./countryRoadRules";

const samples = [
  [p1, p1Solution.edges],
  [p2, p2Solution.edges],
  [p3, p3Solution.edges],
] as const;

const board = (width: number, height: number, ...dots: [number, number][]): MiddleLoopCanon => ({
  width,
  height,
  dots: dots.map(([dr, dc]) => ({ dr, dc })),
});
/** Player values for a path through cells given as "rc" digits, and for × marks. */
function values(path: string, crosses = ""): Record<string, number> {
  const out: Record<string, number> = {};
  const cells = path.split(" ").filter(Boolean).map((s) => [Number(s[0]), Number(s[1])]);
  cells.slice(1).forEach(([r, c], i) => {
    const [pr, pc] = cells[i];
    out[`${r === pr ? "h" : "v"}:${Math.min(r, pr)},${Math.min(c, pc)}`] = 1;
  });
  for (const s of crosses.split(" ").filter(Boolean)) out[`m:${s[0]},${s[1]}`] = CROSS;
  return out;
}
const solved = (canon: MiddleLoopCanon, path: string) => validateMiddleLoop(canon, fromValues(canon.height, canon.width, values(path)).loop);
const broken = (canon: MiddleLoopCanon, path: string, crosses = "") => {
  const { loop, marks } = fromValues(canon.height, canon.width, values(path, crosses));
  const { dots, segments } = brokenClues(canon, loop, marks);
  return { dots: [...dots].sort(), segments: segments.size };
};
const RING = "00 01 02 12 22 21 20 10 00"; // round a 3x3 board

describe("middle loop rules", () => {
  it("accepts every sample's solution, nothing red in it or on the way to it", () => {
    for (const [canon, loop] of samples) {
      const deg = degrees(canon.height, canon.width, loop);
      const marks = deg.map((row) => row.map((d) => (d > 0 ? DOT : CROSS)));
      expect(validateMiddleLoop(canon, loop)).toBe(true);
      expect(middleLoopProgress(canon, loop)).toBe(100);
      const all = toValues(loop, marks);
      expect(fromValues(canon.height, canon.width, all)).toEqual({ loop, marks });
      // Any part of the solution leaves every dot possible.
      for (let k = 2; k < 7; k++) {
        const part = Object.fromEntries(Object.entries(all).filter((_, i) => i % k !== 0));
        const some = fromValues(canon.height, canon.width, part);
        expect(brokenClues(canon, some.loop, some.marks)).toEqual({ dots: new Set(), segments: new Set() });
        expect(validateMiddleLoop(canon, some.loop)).toBe(false);
      }
    }
  });

  it("wants each dot in the exact middle of its straight part", () => {
    expect(solved(board(3, 3, [1, 3], [3, 5]), RING)).toBe(true); // centres of cells
    expect(solved(board(3, 3, [1, 2]), RING)).toBe(false); // nearer one end
    expect(solved(board(3, 3, [1, 1]), RING)).toBe(false); // on a turn
    expect(solved(board(3, 3, [3, 3]), RING)).toBe(false); // off the loop
    expect(solved(board(2, 2, [1, 2], [2, 1]), "00 01 11 10 00")).toBe(true); // on lines
    expect(solved(board(4, 2, [1, 4]), "00 01 02 03 13 12 11 10 00")).toBe(true);
    expect(solved(board(4, 2, [1, 4], [3, 2]), "00 01 02 03 13 12 11 10 00")).toBe(false);
  });

  it("wants one closed loop", () => {
    expect(solved(board(3, 3, [1, 3]), "00 01 02 12 22 21 20 10")).toBe(false);
    const two = { ...values("00 01 11 10 00"), ...values("03 04 14 13 03") };
    expect(validateMiddleLoop(board(5, 2, [1, 2], [1, 8]), fromValues(2, 5, two).loop)).toBe(false);
  });

  it("reddens a dot only once it can't be a middle any more", () => {
    const canon = board(5, 2, [1, 5]); // the centre of R1C3
    expect(broken(canon, "").dots).toEqual([]);
    expect(broken(canon, "02 03 13").dots).toEqual([]); // one to the right: one to the left is open
    expect(broken(canon, "13 03 02 01 00").dots).toEqual(["1,5"]); // one right, two left
    expect(broken(canon, "02 03", "01").dots).toEqual(["1,5"]); // × on the other side
    expect(broken(canon, "02 03", "00").dots).toEqual([]);
    expect(broken(canon, "02 03 04", "00").dots).toEqual(["1,5"]);
    expect(broken(canon, "12 02 03").dots).toEqual(["1,5"]); // turns on it
    expect(broken(canon, "", "02").dots).toEqual(["1,5"]);
    expect(broken(board(5, 2, [1, 3]), "01 02 03").dots).toEqual(["1,3"]); // the border is nearer

    const between = board(4, 2, [1, 4]); // between R1C2 and R1C3
    expect(broken(between, "").dots).toEqual([]);
    expect(broken(between, "11 01 02 12").dots).toEqual([]);
    expect(broken(between, "11 01 02 03").dots).toEqual(["1,4"]);
    expect(broken(between, "", "01").dots).toEqual(["1,4"]);
    expect(broken(between, "", "00").dots).toEqual([]);
  });

  it("reddens branches, and closed loops that leave something out", () => {
    const empty = board(5, 3);
    expect(broken(empty, "00 01 02 01 11").segments).toBe(3);
    expect(broken(empty, "00 01 11 10 00").segments).toBe(0);
    expect(broken(board(5, 3, [1, 2]), "00 01 11 10 00").segments).toBe(0);
    expect(broken(board(5, 3, [1, 2], [1, 8]), "00 01 11 10 00").segments).toBe(4);
    expect(broken(board(5, 3, [3, 3]), "00 01 11 10 00").segments).toBe(0);
    const extra = fromValues(3, 5, { ...values("00 01 11 10 00"), ...values("03 04") });
    expect(brokenClues(empty, extra.loop, extra.marks).segments.size).toBe(4);
  });

  it("counts finished dots as progress", () => {
    const canon = board(3, 3, [1, 3], [3, 5]);
    const at = (path: string) => middleLoopProgress(canon, fromValues(3, 3, values(path)).loop);
    expect(at("")).toBe(0);
    expect(at("00 01 02 12")).toBe(0); // the left end is loose
    expect(at("10 00 01 02 12")).toBe(50);
    expect(at(RING)).toBe(100);
    expect(middleLoopProgress(board(3, 3), fromValues(3, 3, {}).loop)).toBe(0);
  });

  it("snaps clicks to cells and lines, never to a corner or the border", () => {
    const near = (x: number, y: number) => {
      const p = nearestDotPlace(4, 3, x, y);
      return p && [p.dr, p.dc];
    };
    expect(near(0.5, 0.5)).toEqual([1, 1]);
    expect(near(1.04, 0.45)).toEqual([1, 2]);
    expect(near(1.1, 1.02)).toEqual([2, 3]); // by a corner
    expect(near(0.98, 0.9)).toEqual([1, 2]);
    expect(near(0.05, 1.5)).toEqual([3, 1]); // by the border
    expect(near(3.99, 2.99)).toEqual([5, 7]);
    expect(near(-0.1, 1)).toBeNull();
  });

  it("toggles dots and drops those a smaller board can't hold", () => {
    const canon = toggleDot(toggleDot(board(3, 3, [5, 2]), { dr: 1, dc: 4 }), { dr: 3, dc: 3 });
    expect(canon).toEqual(board(3, 3, [1, 4], [3, 3], [5, 2]));
    expect(toggleDot(canon, { dr: 3, dc: 3 })).toEqual(board(3, 3, [1, 4], [5, 2]));
    expect(resize(canon, 2, 3)).toEqual(board(2, 3, [3, 3], [5, 2]));
    expect(resize(canon, 3, 2)).toEqual(board(3, 2, [1, 4], [3, 3]));
  });

  it("lists format problems", () => {
    expect(middleLoopFormatProblems(board(3, 3, [1, 1], [1, 2], [5, 5]))).toEqual([]);
    const bad = middleLoopFormatProblems(board(3, 3, [2, 2], [0, 1], [1, 6], [3, 3], [3, 3]));
    expect(bad.map((p) => p.message)).toEqual([
      "Dot at (2,2) is on a grid corner",
      "Dot at (0,1) is not inside the board",
      "Dot at (1,6) is not inside the board",
      "Two dots at (3,3)",
    ]);
  });
});
