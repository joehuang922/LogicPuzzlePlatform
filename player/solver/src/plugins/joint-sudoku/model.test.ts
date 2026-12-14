import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { classify, solve } from "../../drivers";
import { gate } from "../../gate";
import { nextHint, nextPlacement } from "../../hint";
import { JointSudokuModel, JointSudokuCanon, buildJointBoard } from ".";
import { SUDOKU_TECHNIQUES } from "../sudoku/techniques";
import { relationKeep } from "../sudoku/units";

const sample = (i: number): JointSudokuCanon =>
  JSON.parse(
    readFileSync(
      fileURLToPath(new URL(`../../../../../docs/joint-sudoku/joint-sudoku-board-${i}.canon.json`, import.meta.url)),
      "utf8"
    )
  );

/** The doc's answer for board 1 (Question 69). */
const ANSWER_1 = [
  [2, 5, 3, 7, 4, 6, 1],
  [4, 3, 7, 6, 1, 5, 2],
  [5, 1, 2, 4, 7, 3, 6],
  [1, 7, 6, 3, 5, 2, 4],
  [3, 2, 4, 1, 6, 7, 5],
  [7, 6, 1, 5, 2, 4, 3],
  [6, 4, 5, 2, 3, 1, 7],
];

/** Board 2 (Question 70), solved with CP-SAT. */
const ANSWER_2 = [
  [6, 5, 3, 1, 7, 2, 4],
  [7, 1, 6, 3, 2, 4, 5],
  [5, 4, 7, 6, 3, 1, 2],
  [3, 7, 4, 2, 5, 6, 1],
  [4, 2, 5, 7, 1, 3, 6],
  [1, 6, 2, 5, 4, 7, 3],
  [2, 3, 1, 4, 6, 5, 7],
];

const ANSWERS = [ANSWER_1, ANSWER_2];
const zeros = (rows: number, cols: number) => Array.from({ length: rows }, () => Array(cols).fill(0));

describe("relationKeep", () => {
  const bits = (...ds: number[]) => ds.reduce((m, d) => m | (1 << d), 0);
  it("adjacent keeps the neighbours of every candidate", () => {
    expect(relationKeep(bits(3), "adjacent") & bits(1, 2, 3, 4, 5, 6, 7)).toBe(bits(2, 4));
    expect(relationKeep(bits(1, 5), "adjacent") & bits(1, 2, 3, 4, 5, 6, 7)).toBe(bits(2, 4, 6));
  });
  it("apart rules out only digits next to every candidate", () => {
    expect(relationKeep(bits(3), "apart") & bits(1, 2, 3, 4, 5, 6, 7)).toBe(bits(1, 3, 5, 6, 7));
    expect(relationKeep(bits(3, 5), "apart") & bits(1, 2, 3, 4, 5, 6, 7)).toBe(bits(1, 2, 3, 5, 6, 7));
    expect(relationKeep(bits(2, 6), "apart") & bits(1, 2, 3, 4, 5, 6, 7)).toBe(bits(1, 2, 3, 4, 5, 6, 7));
  });
});

describe("joint sudoku gate", () => {
  it("proves both samples unique, with the doc's answers", () => {
    for (const i of [1, 2]) {
      const result = gate(64, sample(i))!;
      expect(result.verdict).toBe("unique");
      expect((result.solution as { hints: number[][] }).hints).toEqual(ANSWERS[i - 1]);
    }
  });

  it("board 2 needs the apart rule: a second grid keeps every joint", () => {
    // CP-SAT's other solution when unjoined neighbours may be consecutive.
    const alt = ANSWER_2.map((row) => row.slice());
    alt[3] = [3, 2, 4, 7, 5, 6, 1];
    alt[4] = [4, 7, 5, 2, 1, 3, 6];
    const canon = sample(2);
    const n = 7;
    let joinedOk = true;
    let apartBroken = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (canon.hints[r][c]) expect(alt[r][c]).toBe(canon.hints[r][c]);
        const pairs: [number, number, number][] = [];
        if (c < n - 1) pairs.push([canon.right[r][c], alt[r][c], alt[r][c + 1]]);
        if (r < n - 1) pairs.push([canon.down[r][c], alt[r][c], alt[r + 1][c]]);
        for (const [j, x, y] of pairs) {
          if (j === 1 && Math.abs(x - y) !== 1) joinedOk = false;
          if (j === 0 && Math.abs(x - y) === 1) apartBroken++;
        }
      }
    }
    const want = [1, 2, 3, 4, 5, 6, 7];
    for (let i = 0; i < n; i++) {
      expect([...alt[i]].sort()).toEqual(want);
      expect(alt.map((row) => row[i]).sort()).toEqual(want);
    }
    expect(joinedOk).toBe(true);
    expect(apartBroken).toBeGreaterThan(0);
  });

  it("finds no solution when a joined given pair isn't consecutive", () => {
    const canon: JointSudokuCanon = { hints: zeros(5, 5), right: zeros(5, 4), down: zeros(4, 5) };
    canon.hints[0][0] = 1;
    canon.hints[0][1] = 4;
    canon.right[0][0] = 1;
    expect(JointSudokuModel.fromCanon(canon).isDead()).toBe(true);
    expect(classify(JointSudokuModel.fromCanon(canon))).toBe("none");
  });

  it("finds no solution when unjoined givens are consecutive", () => {
    const canon: JointSudokuCanon = { hints: zeros(5, 5), right: zeros(5, 4), down: zeros(4, 5) };
    canon.hints[2][2] = 3;
    canon.hints[3][2] = 4;
    expect(classify(JointSudokuModel.fromCanon(canon))).toBe("none");
  });
});

describe("joint sudoku hints", () => {
  it("candidates drop digits that break a joint or an apart pair with a given", () => {
    const canon = sample(1);
    const board = buildJointBoard(canon, {});
    // (1,0) is joined to the given 3 at (1,1): only 2 or 4.
    expect(board.candidates[7].every((d) => d === 2 || d === 4)).toBe(true);
    // (0,1) is unjoined beside the given 2 at (0,0) and the given 3 at (1,1).
    for (const d of [1, 2, 3, 4]) expect(board.candidates[1]).not.toContain(d);
  });

  it("the joint rung only removes digits the solution doesn't use", () => {
    for (const i of [1, 2]) {
      const canon = sample(i);
      const sol = solve(JointSudokuModel.fromCanon(canon))!;
      let board = buildJointBoard(canon, {});
      const rung = SUDOKU_TECHNIQUES.find((t) => t.name === "joint")!;
      let fired = 0;
      for (let step = rung.apply(board); step; step = rung.apply(board)) {
        for (const { cell, digits } of step.eliminations!) {
          expect(digits).not.toContain(sol[Math.floor(cell / 7)][cell % 7]);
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
        const step = nextPlacement(64, canon, values);
        expect(step, `sample ${i} stuck after ${k} placements`).not.toBeNull();
        const { cell, value } = step!.placement!;
        const [r, c] = [Math.floor(cell / 7), cell % 7];
        expect(value).toBe(answer[r][c]);
        values[`${c},${r}`] = value;
      }
      expect(nextHint(64, canon, values)).toBeNull();
    }
  });
});
