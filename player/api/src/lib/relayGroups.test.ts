import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { gate } from "@puzzle/solver";
import { MemberPuzzle, RelayMember, cellDigit, chainProblems, parseMembers } from "./relayGroups";

// The sample relay (docs/relay): Q164 gives A to Q165, which gives B to Q166, which
// gives C to the next question. The parsed canons leave label cells blank; as saved,
// the carried digit is a given (A = 1, B = 9).
const DOCS = join(__dirname, "../../../../docs/relay");
function canon(n: number): { hints: number[][] } {
  return JSON.parse(readFileSync(join(DOCS, `relay-${n}.canon.json`), "utf8"));
}

function saved(n: number, carried: [number, number, number][] = []): MemberPuzzle {
  const c = canon(n);
  for (const [r, col, v] of carried) c.hints[r][col] = v;
  const g = gate(1, c);
  return {
    id: `q${n}`,
    title: `Q${n}`,
    puzzleType: 1,
    srcCollection: 7,
    deleted: false,
    canon: c,
    solution: g?.verdict === "unique" ? g.solution : null,
  };
}

const Q164 = saved(164);
const Q165 = saved(165, [[8, 0, 1]]);
const Q166 = saved(166, [[6, 7, 9]]);
const PUZZLES = new Map([Q164, Q165, Q166].map((p) => [p.id, p]));

const CHAIN: RelayMember[] = [
  { puzzleId: "q164", labels: [{ label: "A", r: 8, c: 8, role: "out" }] },
  {
    puzzleId: "q165",
    labels: [
      { label: "A", r: 8, c: 0, role: "in" },
      { label: "B", r: 5, c: 7, role: "out" },
    ],
  },
  {
    puzzleId: "q166",
    labels: [
      { label: "B", r: 6, c: 7, role: "in" },
      { label: "C", r: 5, c: 4, role: "out" },
    ],
  },
];

const clone = (chain: RelayMember[]): RelayMember[] => JSON.parse(JSON.stringify(chain));

describe("the sample relay", () => {
  it("solves to the digits the labels carry", () => {
    expect(cellDigit(1, Q164.solution, 8, 8)).toBe(1);
    expect(cellDigit(1, Q165.solution, 5, 7)).toBe(9);
    expect(cellDigit(1, Q166.solution, 5, 4)).toBe(6);
  });

  it("is a valid chain, its last board waiting to give C", () => {
    expect(chainProblems(CHAIN, PUZZLES, 7)).toEqual([]);
  });
});

describe("chainProblems", () => {
  it("refuses a label whose source board is missing", () => {
    expect(chainProblems(CHAIN.slice(1), PUZZLES, 7)).toEqual([
      "Label A on Q165 has no source board in the chain",
    ]);
  });

  it("refuses an unpaired out label before the last board", () => {
    const chain = CHAIN.slice(0, 2);
    chain[0] = { ...chain[0], labels: [...chain[0].labels, { label: "D", r: 0, c: 0, role: "out" }] };
    expect(chainProblems(chain, PUZZLES, 7)).toEqual(["Label D on Q164 has no board to carry it to"]);
  });

  it("refuses roles against the order", () => {
    const chain = clone(CHAIN);
    chain[0].labels[0].role = "in";
    chain[1].labels[0].role = "out";
    expect(chainProblems(chain, PUZZLES, 7)).toEqual([
      'Label A: the earlier board must give it ("out") and the later one take it ("in")',
    ]);
  });

  it("refuses a carried digit that disagrees", () => {
    const chain = clone(CHAIN);
    chain[0].labels[0] = { label: "A", r: 0, c: 0, role: "out" }; // Q164's r1c1 is not 1
    const problems = chainProblems(chain, PUZZLES, 7);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^Label A: Q164 gives \d but Q165 has 1 there$/);
  });

  it("refuses a carried digit that isn't a given", () => {
    const blank = saved(165); // as parsed: two solutions, no saved one
    expect(chainProblems(CHAIN, new Map([...PUZZLES, ["q165", blank]]), 7)).toEqual([
      "Label A: Q165 has no verified solution",
      "Label B: Q165 has no verified solution",
    ]);
    const solvedButNotGiven = { ...Q165, canon: canon(165) };
    expect(chainProblems(CHAIN, new Map([...PUZZLES, ["q165", solvedButNotGiven]]), 7)).toEqual([
      "Label A: Q165 must have the carried 1 as a given there",
    ]);
  });

  it("refuses members outside the collection, deleted, missing, repeated or of another type", () => {
    const puzzles = new Map(PUZZLES);
    puzzles.set("q164", { ...Q164, srcCollection: 8 });
    puzzles.set("q165", { ...Q165, deleted: true, puzzleType: 6 });
    const problems = chainProblems([...CHAIN, { puzzleId: "nope", labels: [] }, CHAIN[0]], puzzles, 7);
    expect(problems).toContain("Q164 is not in this collection");
    expect(problems).toContain("Q165 is deleted");
    expect(problems).toContain("Q165 is not a sudoku-family puzzle");
    expect(problems).toContain("Puzzle nope doesn't exist");
    expect(problems).toContain("Q164 is in the chain twice");
  });

  it("refuses labels off the board, doubled on a board, or on three boards", () => {
    const chain = clone(CHAIN);
    chain[0].labels.push({ label: "E", r: 9, c: 0, role: "out" });
    chain[2].labels.push({ label: "F", r: 6, c: 7, role: "out" }, { label: "B", r: 0, c: 0, role: "out" });
    const problems = chainProblems(chain, PUZZLES, 7);
    expect(problems).toContain("Q164: label E (row 10, column 1) is off the board");
    expect(problems).toContain("Q166: two labels on row 7, column 8");
    expect(problems).toContain("Q166: label B twice");
    expect(problems).toContain("Label B is on 3 boards; a label links two");
  });
});

describe("cellDigit", () => {
  it("reads combo sudoku by whole-board cell, its subboards placed by room", () => {
    const grid = (v: number) => Array.from({ length: 9 }, () => Array(9).fill(v));
    const combo = { subboards: [{ x: 0, y: 0, hints: grid(1) }, { x: 2, y: 2, hints: grid(2) }] };
    expect(cellDigit(2, combo, 0, 0)).toBe(1);
    expect(cellDigit(2, combo, 14, 14)).toBe(2);
    expect(cellDigit(2, combo, 0, 14)).toBeUndefined();
    const solution = { subboards: [{ x: 2, y: 2, answers: grid(5) }] };
    expect(cellDigit(2, solution, 6, 6)).toBe(5);
  });
});

describe("parseMembers", () => {
  it("reads a chain", () => {
    expect(parseMembers(CHAIN)).toEqual({ members: CHAIN });
  });

  it("names what's wrong", () => {
    expect(parseMembers([])).toEqual({ error: "members must be a non-empty list" });
    expect(parseMembers([{ labels: [] }])).toEqual({ error: "members[0].puzzleId is required" });
    expect(parseMembers([{ puzzleId: "a", labels: [{ label: "ab", r: 0, c: 0, role: "in" }] }])).toEqual({
      error: "members[0].labels[0].label must be one capital letter",
    });
    expect(parseMembers([{ puzzleId: "a", labels: [{ label: "A", r: -1, c: 0, role: "in" }] }])).toEqual({
      error: "members[0].labels[0]: r and c must be whole numbers from 0",
    });
    expect(parseMembers([{ puzzleId: "a", labels: [{ label: "A", r: 0, c: 0, role: "x" }] }])).toEqual({
      error: 'members[0].labels[0].role must be "in" or "out"',
    });
  });
});
