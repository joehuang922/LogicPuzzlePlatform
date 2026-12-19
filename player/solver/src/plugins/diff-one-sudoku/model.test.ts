import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { classify } from "../../drivers";
import { gate } from "../../gate";
import { nextHint, nextPlacement } from "../../hint";
import { DiffOneSudokuModel, DiffOneSudokuCanon, buildDiffOneBoard } from ".";

const sample = (i: number): DiffOneSudokuCanon =>
  JSON.parse(
    readFileSync(
      fileURLToPath(new URL(`../../../../../docs/diff-1-sudoku/diff-1-sudoku-board-${i}.canon.json`, import.meta.url)),
      "utf8"
    )
  );

const grid = (rows: string[]) => rows.map((r) => [...r].map(Number));

/** The four samples' solutions (exhaustive search; board 1 is the doc's answer). */
const ANSWERS = [
  grid(["296475831", "754183296", "813296574", "529617483", "387954612", "461328957", "972541368", "648739125", "135862749"]),
  grid(["325917846", "914386527", "678425913", "562879134", "489132675", "731564289", "296741358", "143658792", "857293461"]),
  grid(["137846952", "629735841", "458192376", "796284513", "842513769", "315679284", "971368425", "563427198", "284951637"]),
  grid(["728413956", "146759283", "359628147", "571842369", "982536714", "634971528", "897265431", "263194875", "415387692"]),
];

const zeros = (rows: number, cols: number) => Array.from({ length: rows }, () => Array(cols).fill(0));
const empty = (): DiffOneSudokuCanon => ({ hints: zeros(9, 9), right: zeros(9, 8), down: zeros(8, 9) });

describe("diff-1 sudoku gate", () => {
  it("proves all four samples unique, with their answers", () => {
    for (const i of [1, 2, 3, 4]) {
      const result = gate(67, sample(i))!;
      expect(result.verdict).toBe("unique");
      expect((result.solution as { hints: number[][] }).hints).toEqual(ANSWERS[i - 1]);
    }
  });

  it("the boxes are units: a digit repeated in a box has no solution", () => {
    const canon = empty();
    canon.hints[0][0] = 5;
    canon.hints[2][2] = 5;
    expect(classify(DiffOneSudokuModel.fromCanon(canon))).toBe("none");
  });

  it("finds no solution when givens across a double line aren't consecutive", () => {
    const canon = empty();
    canon.hints[4][4] = 2;
    canon.hints[4][5] = 6;
    canon.right[4][4] = 1;
    expect(DiffOneSudokuModel.fromCanon(canon).isDead()).toBe(true);
  });

  it("finds no solution when neighbouring givens without a line are consecutive", () => {
    const canon = empty();
    canon.hints[3][2] = 7;
    canon.hints[4][2] = 8;
    expect(classify(DiffOneSudokuModel.fromCanon(canon))).toBe("none");
  });
});

describe("diff-1 sudoku hints", () => {
  it("candidates drop digits that break a double line or an apart pair with a given", () => {
    const canon = sample(1);
    const board = buildDiffOneBoard(canon, {});
    // (1,1) has a double line to the given 4 at (1,2): only 3 or 5.
    expect(board.candidates[1 * 9 + 1].every((d) => d === 3 || d === 5)).toBe(true);
    // (0,1) is beside the given 2 at (0,0) with no line: no 1 or 3 (and no 2, its row).
    for (const d of [1, 2, 3]) expect(board.candidates[1]).not.toContain(d);
  });

  it("walks every sample from empty to solved, every step correct", () => {
    for (const i of [1, 2, 3, 4]) {
      const canon = sample(i);
      const answer = ANSWERS[i - 1];
      const values: Record<string, number> = {};
      const open = canon.hints.flat().filter((v) => v === 0).length;
      for (let k = 0; k < open; k++) {
        const step = nextPlacement(67, canon, values);
        expect(step, `sample ${i} stuck after ${k} placements`).not.toBeNull();
        const { cell, value } = step!.placement!;
        const [r, c] = [Math.floor(cell / 9), cell % 9];
        expect(value).toBe(answer[r][c]);
        values[`${c},${r}`] = value;
      }
      expect(nextHint(67, canon, values)).toBeNull();
    }
  });
});
