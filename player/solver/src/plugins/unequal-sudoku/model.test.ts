import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { classify, solve } from "../../drivers";
import { gate } from "../../gate";
import { nextHint, nextPlacement } from "../../hint";
import { UnequalSudokuModel } from "./model";
import { UnequalSudokuCanon, buildUnequalBoard } from "./board";
import { SUDOKU_TECHNIQUES } from "../sudoku/techniques";

const sample = (i: number): UnequalSudokuCanon =>
  JSON.parse(
    readFileSync(
      fileURLToPath(new URL(`../../../../../docs/unequal-sudoku/unequal-sudoku-board-${i}.canon.json`, import.meta.url)),
      "utf8"
    )
  );

/** The doc's answer for board 1 (Question 60). */
const ANSWER_1 = [
  [4, 5, 6, 7, 8, 1, 9, 3, 2],
  [8, 1, 2, 9, 4, 3, 5, 6, 7],
  [3, 7, 9, 6, 5, 2, 8, 1, 4],
  [9, 3, 4, 8, 6, 5, 7, 2, 1],
  [1, 2, 7, 4, 3, 9, 6, 8, 5],
  [5, 6, 8, 1, 2, 7, 3, 4, 9],
  [2, 9, 3, 5, 1, 8, 4, 7, 6],
  [7, 4, 1, 3, 9, 6, 2, 5, 8],
  [6, 8, 5, 2, 7, 4, 1, 9, 3],
];

const empty = () => Array.from({ length: 9 }, () => Array(9).fill(0));

/** Every row, column and box holds 1-9, every given kept, every sign holds. */
function assertValid(canon: UnequalSudokuCanon, g: number[][]) {
  const all = (cells: number[]) => expect([...cells].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  for (let i = 0; i < 9; i++) {
    all(g[i]);
    all(g.map((row) => row[i]));
    const br = 3 * Math.floor(i / 3);
    const bc = 3 * (i % 3);
    all([0, 1, 2].flatMap((dr) => [0, 1, 2].map((dc) => g[br + dr][bc + dc])));
  }
  const holds = (sign: number, a: number, b: number) => sign === 0 || (sign === 1 ? a < b : a > b);
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (canon.hints[r][c]) expect(g[r][c]).toBe(canon.hints[r][c]);
      if (c < 8) expect(holds(canon.right[r][c], g[r][c], g[r][c + 1])).toBe(true);
      if (r < 8) expect(holds(canon.down[r][c], g[r][c], g[r + 1][c])).toBe(true);
    }
  }
}

describe("unequal sudoku gate", () => {
  it("proves both samples unique", () => {
    for (const i of [1, 2]) {
      const canon = sample(i);
      const result = gate(29, canon)!;
      expect(result.verdict).toBe("unique");
      const grid = (result.solution as { hints: number[][] }).hints;
      assertValid(canon, grid);
      if (i === 1) expect(grid).toEqual(ANSWER_1);
    }
  });

  it("without signs a sparse board is ambiguous", () => {
    const canon = sample(1);
    const flat = { ...canon, right: canon.right.map((r) => r.map(() => 0)), down: canon.down.map((r) => r.map(() => 0)) };
    expect(classify(UnequalSudokuModel.fromCanon(flat))).toBe("multiple");
  });

  it("finds no solution when a given breaks a sign", () => {
    const canon: UnequalSudokuCanon = { hints: empty(), right: empty().map((r) => r.slice(1)), down: empty().slice(1) };
    canon.hints[0][0] = 9;
    canon.right[0][0] = 1; // (0,0) < (0,1), but (0,0) is 9
    expect(UnequalSudokuModel.fromCanon(canon).isDead()).toBe(true);
    expect(classify(UnequalSudokuModel.fromCanon(canon))).toBe("none");
  });

  it("finds no solution for a sign cycle", () => {
    const canon: UnequalSudokuCanon = { hints: empty(), right: empty().map((r) => r.slice(1)), down: empty().slice(1) };
    // a = (0,0), b = (0,1), c = (1,0), d = (1,1).
    canon.right[0][0] = 1; // a < b
    canon.down[0][1] = 1; // b < d
    canon.down[0][0] = 2; // a > c
    canon.right[1][0] = 1; // c < d: c < a < b < d, consistent
    expect(classify(UnequalSudokuModel.fromCanon(canon))).toBe("multiple");
    canon.right[1][0] = 2; // c > d: c < a < b < d < c
    expect(classify(UnequalSudokuModel.fromCanon(canon))).toBe("none");
  });
});

describe("unequal sudoku hints", () => {
  it("the inequality rung only removes digits the solution doesn't use", () => {
    for (const i of [1, 2]) {
      const canon = sample(i);
      const sol = solve(UnequalSudokuModel.fromCanon(canon))!;
      let board = buildUnequalBoard(canon, {});
      const ineq = SUDOKU_TECHNIQUES.find((t) => t.name === "inequality")!;
      let fired = 0;
      for (let step = ineq.apply(board); step; step = ineq.apply(board)) {
        for (const { cell, digits } of step.eliminations!) {
          expect(digits).not.toContain(sol[Math.floor(cell / 9)][cell % 9]);
        }
        board = board.withEliminations(step.eliminations!);
        fired++;
      }
      expect(fired).toBeGreaterThan(0);
    }
  });

  it("candidates drop digits that break a sign with a filled neighbour", () => {
    const canon = sample(1);
    // (0,2) is a given 6; right[0][1] = 1 says (0,1) < (0,2).
    const board = buildUnequalBoard(canon, {});
    expect(Math.max(...board.candidates[1])).toBeLessThan(6);
  });

  it("walks both samples from empty to solved, every step correct", () => {
    for (const i of [1, 2]) {
      const canon = sample(i);
      const sol = solve(UnequalSudokuModel.fromCanon(canon))!;
      const values: Record<string, number> = {};
      const open = canon.hints.flat().filter((v) => v === 0).length;
      for (let k = 0; k < open; k++) {
        const step = nextPlacement(29, canon, values);
        expect(step, `sample ${i} stuck after ${k} placements`).not.toBeNull();
        const { cell, value } = step!.placement!;
        expect(value).toBe(sol[Math.floor(cell / 9)][cell % 9]);
        values[`${cell % 9},${Math.floor(cell / 9)}`] = value;
      }
      expect(nextHint(29, canon, values)).toBeNull();
    }
  });
});
