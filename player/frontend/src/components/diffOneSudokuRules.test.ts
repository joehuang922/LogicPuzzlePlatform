import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DiffOneSudokuCanon } from "../types/canon";
import { diffOneSudokuConflicts, diffOneSudokuSolved, diffOneSudokuWarnings } from "./diffOneSudokuRules";

const sample = (i: number): DiffOneSudokuCanon =>
  JSON.parse(readFileSync(join(__dirname, `../../../../docs/diff-1-sudoku/diff-1-sudoku-board-${i}.canon.json`), "utf8"));

const grid = (rows: string[]) => rows.map((r) => [...r].map(Number));
// Board 1's answer (the doc's).
const ANSWER_1 = grid(["296475831", "754183296", "813296574", "529617483", "387954612", "461328957", "972541368", "648739125", "135862749"]);
const zeros = (rows: number, cols: number) => Array.from({ length: rows }, () => Array(cols).fill(0));
const empty = (): DiffOneSudokuCanon => ({ hints: zeros(9, 9), right: zeros(9, 8), down: zeros(8, 9) });

describe("diff-1 sudoku rules", () => {
  it("accepts board 1's answer", () => {
    expect(diffOneSudokuSolved(ANSWER_1, sample(1))).toBe(true);
    const { cells, gaps } = diffOneSudokuConflicts(ANSWER_1, sample(1));
    expect(cells.size).toBe(0);
    expect(gaps.size).toBe(0);
  });

  it("is not solved while a cell is empty", () => {
    const g = ANSWER_1.map((r) => r.slice());
    g[4][4] = 0;
    expect(diffOneSudokuSolved(g, sample(1))).toBe(false);
  });

  it("flags a box repeat that rows and columns alone miss", () => {
    const g = zeros(9, 9);
    g[0][0] = 5;
    g[1][2] = 5;
    const { cells } = diffOneSudokuConflicts(g, empty());
    expect([...cells].sort()).toEqual(["0,0", "2,1"]);
  });

  it("flags a double line whose digits aren't consecutive", () => {
    const canon = empty();
    canon.right[2][3] = 1;
    const g = zeros(9, 9);
    g[2][3] = 4;
    g[2][4] = 6;
    const { cells, gaps } = diffOneSudokuConflicts(g, canon);
    expect([...gaps]).toEqual(["r:2,3"]);
    expect([...cells].sort()).toEqual(["3,2", "4,2"]);
  });

  it("flags consecutive neighbours without a double line", () => {
    const g = zeros(9, 9);
    g[5][7] = 8;
    g[6][7] = 9;
    const { cells, gaps } = diffOneSudokuConflicts(g, empty());
    expect([...gaps]).toEqual(["d:5,7"]);
    expect([...cells].sort()).toEqual(["7,5", "7,6"]);
  });

  it("an empty cell never breaks a pair", () => {
    const canon = empty();
    canon.down[0][0] = 1;
    const g = zeros(9, 9);
    g[0][0] = 3;
    expect(diffOneSudokuConflicts(g, canon).gaps.size).toBe(0);
  });
});

describe("diff-1 sudoku warnings", () => {
  it("has none on the four samples", () => {
    for (const i of [1, 2, 3, 4]) expect(diffOneSudokuWarnings(sample(i)).messages).toEqual([]);
  });

  it("warns on no givens, repeats and broken pairs", () => {
    expect(diffOneSudokuWarnings(empty()).messages).toEqual(["No givens"]);
    const canon = empty();
    canon.hints[0][0] = 5;
    canon.hints[2][2] = 5;
    canon.hints[4][4] = 2;
    canon.hints[4][5] = 7;
    canon.right[4][4] = 1;
    canon.hints[7][0] = 3;
    canon.hints[8][0] = 4;
    const { messages, cells } = diffOneSudokuWarnings(canon);
    expect(messages).toEqual([
      "Givens repeat a digit in a row, column or box",
      "1 double line joins givens that aren't consecutive",
      "1 pair of neighbouring givens without a double line is consecutive",
    ]);
    expect(cells.has("0,0") && cells.has("2,2") && cells.has("4,4") && cells.has("0,8")).toBe(true);
  });
});
