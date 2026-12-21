import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NumberSkeletonCanon } from "../types/canon";
import {
  boardGrid, candidates, filledCells, findSlots, formatProblems, isSolved, parseNumberLines,
  placementsFromValues, placementsToAnswer, valuesFromAnswer, warnings,
} from "./numberSkeletonRules";

const sample = (i: number): NumberSkeletonCanon =>
  JSON.parse(readFileSync(join(__dirname, `../../../../docs/number-skeleton/number-skeleton-board-${i}.canon.json`), "utf8"));

// The rules page example and its printed answer.
const example: NumberSkeletonCanon = {
  cells: [[1, 1, 0, 0, 1], [0, 1, 1, 1, 1], [1, 0, 1, 0, 1], [1, 1, 1, 1, 0], [1, 0, 0, 1, 1]],
  numbers: ["15", "35", "51", "53", "153", "315", "513", "1353", "5315"],
};
const exampleSolution = ["51##1", "#5315", "5#1#3", "1353#", "3##53"];

// Board 1's unique solution (CP-SAT).
const board1Solution = [
  "41123#2#2", "###3#4343", "3442##1#2", "#3#41124#", "#1##3##4#",
  "#51132#2#", "3#4##5312", "4432#3###", "3#3#41144",
];

/** Placements reading a solved grid: each slot takes the first unused number spelling it. */
function solvedPlacements(canon: NumberSkeletonCanon, solution: string[]): Map<number, number> {
  const slots = findSlots(canon.cells);
  const placed = new Map<number, number>();
  const used = new Set<number>();
  for (const s of slots) {
    const digits = s.cells.map(([r, c]) => solution[r][c]).join("");
    const n = canon.numbers.findIndex((x, i) => x === digits && !used.has(i));
    expect(n).toBeGreaterThanOrEqual(0);
    used.add(n);
    placed.set(s.index, n);
  }
  return placed;
}

describe("numberSkeletonRules", () => {
  it("finds the example's slots, across first", () => {
    const slots = findSlots(example.cells);
    expect(slots.map((s) => `${s.dir[0]}${s.r}${s.c}:${s.length}`)).toEqual([
      "a00:2", "a11:4", "a30:4", "a43:2", "d01:2", "d04:3", "d12:3", "d20:3", "d33:2",
    ]);
  });

  it("solves the example with the printed answer", () => {
    const slots = findSlots(example.cells);
    const placed = solvedPlacements(example, exampleSolution);
    expect(isSolved(example, slots, placed)).toBe(true);
    expect(boardGrid(example, slots, placed).map((row) => row.map((d) => d || "#").join(""))).toEqual(exampleSolution);
    expect(placementsToAnswer(slots, placed).slice(0, 2)).toEqual([
      { number: 2, r: 0, c: 0, dir: "across" },
      { number: 8, r: 1, c: 1, dir: "across" },
    ]);
  });

  it("solves the samples with their solutions, and not with two numbers swapped", () => {
    const canon = sample(1);
    const slots = findSlots(canon.cells);
    const placed = solvedPlacements(canon, board1Solution);
    expect(isSolved(canon, slots, placed)).toBe(true);
    const a = slots.find((s) => s.length === 3)!.index;
    const b = slots.filter((s) => s.length === 3)[1].index;
    const swapped = new Map(placed);
    swapped.set(a, placed.get(b)!);
    swapped.set(b, placed.get(a)!);
    expect(isSolved(canon, slots, swapped)).toBe(false);
    expect(formatProblems(sample(2), findSlots(sample(2).cells))).toEqual([]);
  });

  it("offers only unused numbers that fit the crossing digits", () => {
    const slots = findSlots(example.cells);
    // 5315 across row 1 puts 5 at (1,1), 3 at (1,2), 5 at (1,4).
    const placed = new Map([[1, 8]]);
    const down01 = slots.find((s) => s.dir === "down" && s.r === 0 && s.c === 1)!;
    expect(candidates(example, slots, placed, down01).map((i) => example.numbers[i])).toEqual(["15", "35"]);
    const across11 = slots[1];
    expect(candidates(example, slots, placed, across11).map((i) => example.numbers[i])).toEqual(["1353", "5315"]);
    expect(filledCells(example, slots, placed)).toBe(4);
  });

  it("round-trips userValues and the saved answer", () => {
    const slots = findSlots(example.cells);
    const placed = solvedPlacements(example, exampleSolution);
    const values = valuesFromAnswer(slots, placementsToAnswer(slots, placed));
    expect(placementsFromValues(values, slots.length, example.numbers.length)).toEqual(placed);
  });

  it("lists format problems and warnings", () => {
    const canon: NumberSkeletonCanon = { cells: [[1, 1, 0], [0, 0, 0], [0, 0, 1]], numbers: ["1x", "7", "12"] };
    const slots = findSlots(canon.cells);
    expect(formatProblems(canon, slots)).toEqual([
      'Number 1 "1x" must be digits only',
      'Number 2 "7" is under 2 digits',
      "0 slots of length 1 but 1 number of 1 digit",
      "1 slot of length 2 but 2 numbers of 2 digits",
    ]);
    expect(warnings(canon, slots)).toEqual(["R3C3 is a white cell in no slot"]);
    expect(parseNumberLines(" 12 \n\n4 5 6\n")).toEqual(["12", "456"]);
  });
});
