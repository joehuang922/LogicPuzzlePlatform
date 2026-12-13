import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { classify, solve } from "../../drivers";
import { gate } from "../../gate";
import { nextHint, nextPlacement } from "../../hint";
import { SudokuModel } from "../sudoku";
import { DiagonalSudokuCanon, DiagonalSudokuModel, diagonalGeometry } from "./index";

const DOCS = fileURLToPath(new URL("../../../../../docs/diagonal-sudoku/", import.meta.url));
const SAMPLES = readdirSync(DOCS)
  .filter((f) => f.endsWith(".canon.json"))
  .sort();
const sample = (file: string): DiagonalSudokuCanon => JSON.parse(readFileSync(DOCS + file, "utf8"));

/** The doc's answer for board 1 (Question 250). */
const ANSWER_1 = [
  [3, 9, 4, 6, 1, 7, 2, 5, 8],
  [8, 7, 6, 5, 4, 2, 1, 9, 3],
  [5, 2, 1, 3, 8, 9, 7, 6, 4],
  [7, 1, 8, 2, 9, 6, 3, 4, 5],
  [4, 3, 2, 7, 5, 8, 9, 1, 6],
  [6, 5, 9, 1, 3, 4, 8, 2, 7],
  [9, 8, 3, 4, 2, 5, 6, 7, 1],
  [1, 4, 7, 9, 6, 3, 5, 8, 2],
  [2, 6, 5, 8, 7, 1, 4, 3, 9],
];

/** Every row, column, box and both diagonals hold 1-9, every given kept. */
function assertValid(canon: DiagonalSudokuCanon, g: number[][]) {
  const all = (cells: number[]) => expect([...cells].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  for (let i = 0; i < 9; i++) {
    all(g[i]);
    all(g.map((row) => row[i]));
    const r0 = Math.floor(i / 3) * 3;
    const c0 = (i % 3) * 3;
    all(Array.from({ length: 9 }, (_, k) => g[r0 + Math.floor(k / 3)][c0 + (k % 3)]));
  }
  all(g.map((row, i) => row[i]));
  all(g.map((row, i) => row[8 - i]));
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (canon.hints[r][c]) expect(g[r][c]).toBe(canon.hints[r][c]);
}

describe("diagonal sudoku", () => {
  it("has the three doc samples", () => {
    expect(SAMPLES).toEqual([
      "diagonal-sudoku-board-1.canon.json",
      "diagonal-sudoku-board-2.canon.json",
      "diagonal-sudoku-board-3.canon.json",
    ]);
  });

  it("adds the two diagonals to the 27 sudoku units", () => {
    const geo = diagonalGeometry();
    expect(geo.units.length).toBe(29);
    expect(geo.units[27]).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80]);
    expect(geo.units[28]).toEqual([8, 16, 24, 32, 40, 48, 56, 64, 72]);
    // The centre is on both diagonals; a corner on one.
    expect(geo.cellUnits[40].filter((u) => geo.kinds[u] === "diag").length).toBe(2);
    expect(geo.peers[0]).toContain(80);
  });

  it("the gate proves every sample unique", () => {
    for (const file of SAMPLES) {
      const canon = sample(file);
      const result = gate(63, canon)!;
      expect(result.verdict, file).toBe("unique");
      const grid = (result.solution as { hints: number[][] }).hints;
      assertValid(canon, grid);
      if (file.endsWith("-1.canon.json")) expect(grid).toEqual(ANSWER_1);
    }
  });

  it("without the diagonals, the samples are not unique", () => {
    for (const file of SAMPLES) {
      expect(classify(SudokuModel.fromCanon(sample(file))), file).not.toBe("unique");
      expect(classify(DiagonalSudokuModel.fromCanon(sample(file))), file).toBe("unique");
    }
  });

  it("walks every sample from empty to solved, every step correct", () => {
    for (const file of SAMPLES) {
      const canon = sample(file);
      const sol = solve(DiagonalSudokuModel.fromCanon(canon))!;
      const values: Record<string, number> = {};
      const open = canon.hints.flat().filter((v) => v === 0).length;
      for (let k = 0; k < open; k++) {
        const step = nextPlacement(63, canon, values);
        expect(step, `${file} stuck after ${k} placements`).not.toBeNull();
        const { cell, value } = step!.placement!;
        expect(value).toBe(sol[Math.floor(cell / 9)][cell % 9]);
        values[`${cell % 9},${Math.floor(cell / 9)}`] = value;
      }
      expect(nextHint(63, canon, values)).toBeNull();
    }
  });
});
