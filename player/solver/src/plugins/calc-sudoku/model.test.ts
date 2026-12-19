import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { classify, solve } from "../../drivers";
import { gate } from "../../gate";
import { nextHint, nextPlacement } from "../../hint";
import { CalcSudokuModel, CalcSudokuCanon, buildCalcBoard } from ".";
import { SUDOKU_TECHNIQUES } from "../sudoku/techniques";
import { relationKeep } from "../sudoku/units";

const sample = (i: number): CalcSudokuCanon =>
  JSON.parse(
    readFileSync(
      fileURLToPath(new URL(`../../../../../docs/calc-sudoku/calc-sudoku-board-${i}.canon.json`, import.meta.url)),
      "utf8"
    )
  );

const rows = (s: string) => s.split(" ").map((r) => [...r].map(Number));
/** Both samples' answers, solved with CP-SAT (differences read as absolute). */
const ANSWERS = [
  rows("548136279 361927458 279584136 196375824 435862791 782491365 813259647 654713982 927648513"),
  rows("264795813 598136247 137824695 921483756 786951324 453267981 642318579 379542168 815679432"),
];
const zeros = (r: number, c: number) => Array.from({ length: r }, () => Array(c).fill(0));

describe("relationKeep for sums and differences", () => {
  const bits = (...ds: number[]) => ds.reduce((m, d) => m | (1 << d), 0);
  const ALL = bits(1, 2, 3, 4, 5, 6, 7, 8, 9);
  it("sum keeps k minus each candidate", () => {
    expect(relationKeep(bits(3, 8), "sum", 11) & ALL).toBe(bits(8, 3));
    expect(relationKeep(bits(9), "sum", 17) & ALL).toBe(bits(8));
    expect(relationKeep(bits(2), "sum", 13) & ALL).toBe(0);
  });
  it("diff keeps each candidate plus or minus k", () => {
    expect(relationKeep(bits(5), "diff", 3) & ALL).toBe(bits(2, 8));
    expect(relationKeep(bits(2, 9), "diff", 6) & ALL).toBe(bits(8, 3));
  });
});

describe("calc sudoku gate", () => {
  it("proves both samples unique, with the CP-SAT answers", () => {
    for (const i of [1, 2]) {
      const result = gate(66, sample(i))!;
      expect(result.verdict).toBe("unique");
      expect((result.solution as { hints: number[][] }).hints).toEqual(ANSWERS[i - 1]);
    }
  });

  it("finds no solution when a sum between givens is wrong", () => {
    const canon: CalcSudokuCanon = { boxes: false, hints: zeros(4, 4), right: zeros(4, 3), down: zeros(3, 4), right_num: zeros(4, 3) };
    canon.hints[0][0] = 1;
    canon.hints[0][1] = 2;
    canon.right_num![0][0] = 4;
    expect(classify(CalcSudokuModel.fromCanon(canon))).toBe("none");
  });
});

describe("calc sudoku hints", () => {
  it("candidates drop digits that break a sum or difference with a given", () => {
    const canon = sample(2);
    const board = buildCalcBoard(canon, {});
    // down_num[1][8] = -2: R2C9 differs by 2 from the given 5 at R3C9, so it is 3 or 7.
    expect(board.candidates[1 * 9 + 8].every((d) => d === 3 || d === 7)).toBe(true);
  });

  it("the arithmetic rung only removes digits the solution doesn't use", () => {
    for (const i of [1, 2]) {
      const canon = sample(i);
      const sol = solve(CalcSudokuModel.fromCanon(canon))!;
      let board = buildCalcBoard(canon, {});
      const rung = SUDOKU_TECHNIQUES.find((t) => t.name === "arithmetic")!;
      let fired = 0;
      for (let step = rung.apply(board); step; step = rung.apply(board)) {
        for (const { cell, digits } of step.eliminations!) {
          expect(digits).not.toContain(sol[Math.floor(cell / 9)][cell % 9]);
        }
        board = board.withEliminations(step.eliminations!);
        fired++;
      }
      expect(fired).toBeGreaterThan(0);
    }
  });

  it("walks both samples from empty to solved, every step correct", () => {
    for (const i of [1, 2]) {
      const canon = sample(i);
      const answer = ANSWERS[i - 1];
      const values: Record<string, number> = {};
      const open = canon.hints.flat().filter((v) => v === 0).length;
      for (let k = 0; k < open; k++) {
        const step = nextPlacement(66, canon, values);
        expect(step, `sample ${i} stuck after ${k} placements`).not.toBeNull();
        const { cell, value } = step!.placement!;
        const [r, c] = [Math.floor(cell / 9), cell % 9];
        expect(value).toBe(answer[r][c]);
        values[`${c},${r}`] = value;
      }
      expect(nextHint(66, canon, values)).toBeNull();
    }
  });
});
