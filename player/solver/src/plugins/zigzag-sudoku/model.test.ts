import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { classify, solve } from "../../drivers";
import { gate } from "../../gate";
import { nextHint, nextPlacement } from "../../hint";
import { ZigzagSudokuCanon, ZigzagSudokuModel, zigzagRooms } from "./index";

const DOCS = fileURLToPath(new URL("../../../../../docs/zigzag-sudoku/", import.meta.url));
const SAMPLES = readdirSync(DOCS)
  .filter((f) => f.endsWith(".canon.json"))
  .sort();
const sample = (file: string): ZigzagSudokuCanon => JSON.parse(readFileSync(DOCS + file, "utf8"));

/** The doc's answer for board 1 (Question 179). */
const ANSWER_1 = [
  [8, 5, 6, 1, 3, 7, 9, 2, 4],
  [1, 4, 5, 9, 6, 2, 8, 7, 3],
  [2, 9, 7, 4, 5, 8, 1, 3, 6],
  [3, 1, 4, 2, 8, 5, 6, 9, 7],
  [7, 8, 3, 6, 2, 9, 4, 1, 5],
  [6, 3, 1, 5, 7, 4, 2, 8, 9],
  [5, 2, 9, 3, 1, 6, 7, 4, 8],
  [9, 7, 2, 8, 4, 3, 5, 6, 1],
  [4, 6, 8, 7, 9, 1, 3, 5, 2],
];

/** Every row, column and room holds 1-9, every given kept. */
function assertValid(canon: ZigzagSudokuCanon, g: number[][]) {
  const all = (cells: number[]) => expect([...cells].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const room = zigzagRooms(canon.edges);
  for (let i = 0; i < 9; i++) {
    all(g[i]);
    all(g.map((row) => row[i]));
    all(g.flatMap((row, r) => row.filter((_, c) => room[r][c] === i)));
  }
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (canon.hints[r][c]) expect(g[r][c]).toBe(canon.hints[r][c]);
}

describe("zigzag sudoku", () => {
  it("has the three doc samples", () => {
    expect(SAMPLES).toEqual([
      "zigzag-sudoku-board-1.canon.json",
      "zigzag-sudoku-board-2.canon.json",
      "zigzag-sudoku-board-3.canon.json",
    ]);
  });

  it("reads nine rooms of nine cells", () => {
    for (const file of SAMPLES) {
      const sizes = new Map<number, number>();
      for (const id of zigzagRooms(sample(file).edges).flat()) sizes.set(id, (sizes.get(id) ?? 0) + 1);
      expect([...sizes.values()], file).toEqual(Array(9).fill(9));
    }
  });

  it("the gate proves every sample unique", () => {
    for (const file of SAMPLES) {
      const canon = sample(file);
      const result = gate(52, canon)!;
      expect(result.verdict, file).toBe("unique");
      const grid = (result.solution as { hints: number[][] }).hints;
      assertValid(canon, grid);
      if (file.endsWith("-1.canon.json")) expect(grid).toEqual(ANSWER_1);
    }
  });

  it("with 3x3 boxes in place of the rooms, board 1 is no longer the same puzzle", () => {
    const canon = sample(SAMPLES[0]);
    // Walls on the 3x3 box lines: a plain sudoku with board 1's givens.
    const boxes = {
      h: Array.from({ length: 8 }, (_, r) => Array(9).fill(r % 3 === 2 ? 1 : 0)),
      v: Array.from({ length: 9 }, () => Array.from({ length: 8 }, (_, c) => (c % 3 === 2 ? 1 : 0))),
    };
    expect(classify(ZigzagSudokuModel.fromCanon({ ...canon, edges: boxes }))).not.toBe("unique");
  });

  it("walks every sample from empty to solved, every step correct", () => {
    for (const file of SAMPLES) {
      const canon = sample(file);
      const sol = solve(ZigzagSudokuModel.fromCanon(canon))!;
      const values: Record<string, number> = {};
      const open = canon.hints.flat().filter((v) => v === 0).length;
      for (let k = 0; k < open; k++) {
        const step = nextPlacement(52, canon, values);
        expect(step, `${file} stuck after ${k} placements`).not.toBeNull();
        const { cell, value } = step!.placement!;
        expect(value).toBe(sol[Math.floor(cell / 9)][cell % 9]);
        values[`${cell % 9},${Math.floor(cell / 9)}`] = value;
      }
      expect(nextHint(52, canon, values)).toBeNull();
    }
  });
});
