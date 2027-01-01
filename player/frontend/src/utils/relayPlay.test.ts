import { describe, expect, it } from "vitest";
import type { RelayGroup } from "../api/client";
import {
  completedBy,
  giversOf,
  liveGroups,
  lockMessage,
  lockOf,
  memberState,
  relayCellsOf,
  relayName,
  takersOf,
} from "./relayPlay";

const group = (id: number, members: RelayGroup["members"], name: string | null = null): RelayGroup => ({
  id, srcCollection: 7, name, members, createdAt: "", updatedAt: "",
});

// Q164 -A-> Q165 -B-> Q166; Q166 also in a second relay giving D to Q170.
const chain = group(1, [
  { puzzleId: "q164", labels: [{ label: "A", r: 0, c: 2, role: "out" }] },
  { puzzleId: "q165", labels: [{ label: "A", r: 8, c: 0, role: "in" }, { label: "B", r: 4, c: 4, role: "out" }] },
  { puzzleId: "q166", labels: [{ label: "B", r: 6, c: 7, role: "in" }] },
]);
const other = group(2, [
  { puzzleId: "q166", labels: [{ label: "D", r: 1, c: 1, role: "out" }] },
  { puzzleId: "q170", labels: [{ label: "D", r: 2, c: 2, role: "in" }] },
]);
const groups = [chain, other];

describe("relay locks", () => {
  it("finds givers and takers through matching letters", () => {
    expect(giversOf("q165", groups)).toEqual([{ puzzleId: "q164", labels: ["A"] }]);
    expect(takersOf("q165", groups)).toEqual([{ puzzleId: "q166", labels: ["B"] }]);
    expect(takersOf("q166", groups)).toEqual([{ puzzleId: "q170", labels: ["D"] }]);
    expect(giversOf("q164", groups)).toEqual([]);
  });

  it("locks a question until its giver is solved", () => {
    expect(lockOf("q166", groups, new Set())).toEqual([{ puzzleId: "q165", labels: ["B"] }]);
    expect(lockOf("q166", groups, new Set(["q165"]))).toEqual([]);
    expect(memberState("q164", groups, new Set(), new Set())).toBe("playable");
    expect(memberState("q165", groups, new Set(), new Set(["q165"]))).toBe("locked");
    expect(memberState("q165", groups, new Set(["q164"]), new Set(["q165"]))).toBe("started");
    expect(memberState("q170", groups, new Set(["q165", "q166"]), new Set())).toBe("playable");
  });

  it("says what to solve first", () => {
    const titles = new Map([["q164", "Q164"]]);
    expect(lockMessage(lockOf("q165", groups, new Set()), titles)).toBe("Solve Q164 (it gives A) first.");
  });

  it("drops deleted members", () => {
    const live = liveGroups(groups, new Set(["q164", "q166", "q170"]));
    expect(live[0].members.map((m) => m.puzzleId)).toEqual(["q164", "q166"]);
    expect(lockOf("q166", live, new Set())).toEqual([]);
  });
});

describe("relay board cells", () => {
  it("marks in and out cells, with the carried digit", () => {
    const hints = Array.from({ length: 9 }, () => Array(9).fill(0));
    hints[6][7] = 9;
    expect(relayCellsOf("q166", groups, 1, { hints })).toEqual([
      { r: 6, c: 7, label: "B", role: "in", digit: 9 },
      { r: 1, c: 1, label: "D", role: "out", digit: undefined },
    ]);
  });

  it("reads combo sudoku cells across subboards", () => {
    const hints = Array.from({ length: 9 }, () => Array(9).fill(0));
    hints[2][0] = 4; // subboard at rooms (1, 1): whole-board cell (5, 3)
    const one = group(3, [
      { puzzleId: "a", labels: [{ label: "E", r: 5, c: 3, role: "out" }] },
      { puzzleId: "b", labels: [{ label: "E", r: 5, c: 3, role: "in" }] },
    ]);
    expect(relayCellsOf("b", [one], 2, { subboards: [{ x: 1, y: 1, hints }] })[0].digit).toBe(4);
  });
});

describe("relay completion", () => {
  it("is reported by the solve that completes it, once", () => {
    expect(completedBy("q166", groups, new Set(["q164"]))).toEqual([]);
    expect(completedBy("q166", groups, new Set(["q164", "q165"]))).toEqual([chain]);
    expect(completedBy("q166", groups, new Set(["q164", "q165", "q166"]))).toEqual([]);
  });

  it("names a relay by its name or its ends", () => {
    const titles = new Map([["q164", "Q164"], ["q166", "Q166"]]);
    expect(relayName(chain, titles)).toBe("Relay Q164 – Q166");
    expect(relayName({ ...chain, name: "Spring relay" }, titles)).toBe("Spring relay");
  });
});
