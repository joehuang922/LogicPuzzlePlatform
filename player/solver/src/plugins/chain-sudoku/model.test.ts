import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { solve } from "../../drivers";
import { gate } from "../../gate";
import { nextHint, nextPlacement } from "../../hint";
import { ChainSudokuCanon, ChainSudokuModel, chainSudokuFormatProblems, sudokuChains } from "./index";

const DOCS = fileURLToPath(new URL("../../../../../docs/chain-sudoku/", import.meta.url));
const SAMPLES = readdirSync(DOCS)
  .filter((f) => f.endsWith(".canon.json"))
  .sort();
const sample = (file: string): ChainSudokuCanon => JSON.parse(readFileSync(DOCS + file, "utf8"));

/** The doc's answer for board 1 (Question 29). */
const ANSWER_1 = [
  [1, 5, 2, 3, 6, 4],
  [4, 6, 3, 5, 2, 1],
  [5, 1, 4, 6, 3, 2],
  [2, 4, 6, 1, 5, 3],
  [6, 3, 1, 2, 4, 5],
  [3, 2, 5, 4, 1, 6],
];

/** Every row, column and chain holds 1-N, every given kept. */
function assertValid(canon: ChainSudokuCanon, g: number[][]) {
  const n = canon.hints.length;
  const digits = Array.from({ length: n }, (_, i) => i + 1);
  const all = (cells: number[]) => expect([...cells].sort((a, b) => a - b)).toEqual(digits);
  for (let i = 0; i < n; i++) {
    all(g[i]);
    all(g.map((row) => row[i]));
  }
  for (const chain of sudokuChains(canon)) all(chain.cells.map((id) => g[Math.floor(id / n)][id % n]));
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (canon.hints[r][c]) expect(g[r][c]).toBe(canon.hints[r][c]);
}

describe("chain sudoku", () => {
  it("reads every sample as N chains of N cells with no format problems", () => {
    expect(SAMPLES).toEqual([1, 2, 3, 4].map((i) => `chain-sudoku-board-${i}.canon.json`));
    for (const file of SAMPLES) {
      const canon = sample(file);
      const n = canon.hints.length;
      expect(chainSudokuFormatProblems(canon), file).toEqual([]);
      const chains = sudokuChains(canon);
      expect(chains.map((chain) => chain.cells.length), file).toEqual(Array(n).fill(n));
    }
  });

  it("board 1 has four black chains and two grey ones", () => {
    const styles = sudokuChains(sample("chain-sudoku-board-1.canon.json")).map((chain) => chain.style);
    expect(styles.filter((s) => s === 1)).toHaveLength(4);
    expect(styles.filter((s) => s === 2)).toHaveLength(2);
  });

  it("the gate proves every sample unique", () => {
    for (const file of SAMPLES) {
      const canon = sample(file);
      const result = gate(53, canon)!;
      expect(result.verdict, file).toBe("unique");
      const grid = (result.solution as { hints: number[][] }).hints;
      assertValid(canon, grid);
      if (file.endsWith("-1.canon.json")) expect(grid).toEqual(ANSWER_1);
    }
  });

  it("walks every sample from empty to solved, every step correct", () => {
    for (const file of SAMPLES) {
      const canon = sample(file);
      const n = canon.hints.length;
      const sol = solve(ChainSudokuModel.fromCanon(canon))!;
      const values: Record<string, number> = {};
      const open = canon.hints.flat().filter((v) => v === 0).length;
      for (let k = 0; k < open; k++) {
        const step = nextPlacement(53, canon, values);
        expect(step, `${file} stuck after ${k} placements`).not.toBeNull();
        const { cell, value } = step!.placement!;
        expect(value).toBe(sol[Math.floor(cell / n)][cell % n]);
        values[`${cell % n},${Math.floor(cell / n)}`] = value;
      }
      expect(nextHint(53, canon, values)).toBeNull();
    }
  });

  describe("format problems", () => {
    const n = 4;
    const empty = (rows: number, cols: number) => Array.from({ length: rows }, () => Array(cols).fill(0));
    /** A 4x4 whose chains are the four rows, all black. */
    const rowsCanon = (): ChainSudokuCanon => ({
      hints: empty(n, n),
      links: { h: Array.from({ length: n }, () => Array(n - 1).fill(1)), v: empty(n - 1, n), dr: empty(n - 1, n - 1), dl: empty(n - 1, n - 1) },
    });

    it("accepts four chains of four", () => {
      expect(chainSudokuFormatProblems(rowsCanon())).toEqual([]);
    });

    it("flags a cell with two styles, a loose cell and wrong-size chains", () => {
      const canon = rowsCanon();
      canon.links.h[3] = [0, 1, 1]; // (3,0) loose; row 3 chain has 3 cells
      canon.links.v[0][0] = 2; // (0,0) and (1,0) grey too: two styles, a grey chain of 2
      const messages = chainSudokuFormatProblems(canon).map((p) => p.message);
      expect(messages).toHaveLength(3);
      expect(messages[0]).toMatch(/two different styles/);
      expect(messages[1]).toMatch(/linked into a chain/);
      expect(messages[2]).toMatch(/4 cells/);
      const problems = chainSudokuFormatProblems(canon);
      expect(problems[0].cells.sort()).toEqual(["0,0", "0,1"]);
      expect(problems[1].cells).toEqual(["0,3"]);
    });

    it("separates crossing diagonals of different styles", () => {
      const canon = rowsCanon();
      canon.links.dr[0][0] = 2;
      canon.links.dl[0][0] = 3;
      const styles = sudokuChains(canon).map((chain) => [chain.style, chain.cells.length]);
      expect(styles).toContainEqual([2, 2]);
      expect(styles).toContainEqual([3, 2]);
    });
  });
});
