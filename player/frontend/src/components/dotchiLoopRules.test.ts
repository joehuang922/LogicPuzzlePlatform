import { describe, it, expect } from "vitest";
import { DotchiLoopCanon } from "../types/canon";
import p1 from "../../../../docs/dotchi-loop/board-dotchi-loop-1.canon.json";
import p1Solution from "../../../../docs/dotchi-loop/board-dotchi-loop-1.solution.json";
import p2 from "../../../../docs/dotchi-loop/board-dotchi-loop-2.canon.json";
import p2Solution from "../../../../docs/dotchi-loop/board-dotchi-loop-2.solution.json";
import p3 from "../../../../docs/dotchi-loop/board-dotchi-loop-3.canon.json";
import p3Solution from "../../../../docs/dotchi-loop/board-dotchi-loop-3.solution.json";
import {
  CROSS,
  brokenClues,
  dotchiLoopFormatProblems,
  dotchiLoopProgress,
  dotchiLoopWarnings,
  fromValues,
  toValues,
  validateDotchiLoop,
} from "./dotchiLoopRules";
import { degrees } from "./countryRoadRules";

const samples = [
  [p1, p1Solution.edges],
  [p2, p2Solution.edges],
  [p3, p3Solution.edges],
] as const;

/** A board from rows of ".", "O", "X" and rows of room letters (one room if left out). */
function board(circles: string, rooms = circles.replace(/\S/g, "a")): DotchiLoopCanon {
  const room = rooms.split(" ");
  return {
    cells: circles.split(" ").map((row) => [...row].map((x) => ".OX".indexOf(x))),
    grids: {
      h: room.slice(1).map((row, r) => [...row].map((x, c) => (x === room[r][c] ? 0 : 1))),
      v: room.map((row) => [...row].slice(1).map((x, c) => (x === row[c] ? 0 : 1))),
    },
  };
}
/** The loop through cells given as "rc" digits. */
function path(canon: DotchiLoopCanon, ...paths: string[]) {
  const values: Record<string, number> = {};
  for (const cells of paths.map((p) => p.split(" ").map((s) => [Number(s[0]), Number(s[1])]))) {
    cells.slice(1).forEach(([r, c], i) => {
      const [pr, pc] = cells[i];
      values[`${r === pr ? "h" : "v"}:${Math.min(r, pr)},${Math.min(c, pc)}`] = 1;
    });
  }
  return fromValues(canon.cells.length, canon.cells[0].length, values).loop;
}
const RING = "00 01 02 12 22 21 20 10 00"; // round a 3x3 board
const solved = (canon: DotchiLoopCanon, ...paths: string[]) => validateDotchiLoop(canon, path(canon, ...paths));
const broken = (canon: DotchiLoopCanon, ...paths: string[]) => {
  const { circles, segments } = brokenClues(canon, path(canon, ...paths));
  return { circles: [...circles].sort(), segments: segments.size };
};

describe("dotchi loop rules", () => {
  it("accepts every sample's solution, nothing red in it or on the way to it", () => {
    for (const [canon, loop] of samples) {
      const marks = degrees(10, 10, loop).map((row, r) => row.map((d, c) => (d === 0 && canon.cells[r][c] === 0 ? CROSS : 0)));
      expect(validateDotchiLoop(canon, loop)).toBe(true);
      expect(dotchiLoopProgress(canon, loop)).toBe(100);
      expect(dotchiLoopFormatProblems(canon)).toEqual([]);
      expect(dotchiLoopWarnings(canon)).toEqual([]);
      const all = toValues(loop, marks);
      expect(fromValues(10, 10, all)).toEqual({ loop, marks });
      for (let k = 2; k < 7; k++) {
        const part = Object.fromEntries(Object.entries(all).filter((_, i) => i % k !== 0));
        const some = fromValues(10, 10, part).loop;
        expect(brokenClues(canon, some)).toEqual({ circles: new Set(), segments: new Set() });
        expect(validateDotchiLoop(canon, some)).toBe(false);
      }
    }
  });

  it("wants all white circles of a room passed the same way", () => {
    expect(solved(board("O.O ... O.."), RING)).toBe(true); // all turns
    expect(solved(board(".O. O.O ..."), RING)).toBe(true); // all straight
    expect(solved(board("OO. ... ..."), RING)).toBe(false); // one of each
    expect(solved(board("OO. ... ...", "abb abb abb"), RING)).toBe(true); // in two rooms
  });

  it("wants every white circle on the loop and no black one", () => {
    expect(solved(board("... .X. ..."), RING)).toBe(true);
    expect(solved(board("... .O. ..."), RING)).toBe(false);
    expect(solved(board("..X ... ..."), RING)).toBe(false);
    expect(solved(board("... ... ..."), RING.slice(0, -3))).toBe(false); // not closed
    expect(solved(board("..... ....."), "00 01 11 10 00", "03 04 14 13 03")).toBe(false); // two
  });

  it("reddens circles only once the loop breaks their rule", () => {
    const canon = board("OO.X .O.. ....", "aabb aabb bbbb");
    expect(broken(canon, "00 01")).toEqual({ circles: [], segments: 0 }); // not passed yet
    expect(broken(canon, "10 00 01")).toEqual({ circles: [], segments: 0 });
    expect(broken(canon, "10 00 01 02").circles).toEqual(["0,0", "0,1"]); // R2C2 isn't passed
    expect(broken(canon, "10 00 01 11").circles).toEqual([]);
    expect(broken(canon, "02 03").circles).toEqual(["0,3"]);
  });

  it("reddens branches, and closed loops that leave something out", () => {
    const square = "00 01 11 10 00";
    expect(broken(board("..... ....."), "00 01 02", "01 11").segments).toBe(3);
    expect(broken(board("..... ....."), square).segments).toBe(0);
    expect(broken(board("O.... ....."), square).segments).toBe(0);
    expect(broken(board("O..O. ....."), square).segments).toBe(4);
    expect(broken(board("..... ....."), square, "03 04").segments).toBe(4);
  });

  it("counts white circles passed as progress, whichever way", () => {
    const canon = board("OO. ..O ..O");
    const at = (...paths: string[]) => dotchiLoopProgress(canon, path(canon, ...paths));
    expect(at("00 01")).toBe(0);
    expect(at("10 00 01 02")).toBe(50);
    expect(at(RING)).toBe(100);
    expect(dotchiLoopProgress(board("... ..."), path(board("... ..."), "00 01"))).toBe(0);
  });

  it("lists format problems and warnings", () => {
    const canon = board("OO. OXO", "aab aab");
    expect(dotchiLoopFormatProblems(canon)).toEqual([]); // any number of circles in a room
    const dangling = { ...canon, grids: { h: canon.grids.h, v: [[1, 1], [0, 1]] } };
    expect(dotchiLoopFormatProblems(dangling).map((p) => p.message)).toEqual(["Wall at R1C1 doesn't close off a room"]);
    const short = { ...canon, grids: { h: [[0, 0]], v: canon.grids.v } };
    expect(dotchiLoopFormatProblems(short).map((p) => p.message)).toEqual(["Walls don't match the 3x2 grid"]);
    expect(dotchiLoopWarnings(board("X.. ...")).map((p) => p.message)).toEqual(["No white circles", "Only one room"]);
  });
});
