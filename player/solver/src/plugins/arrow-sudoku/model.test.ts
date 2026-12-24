import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gate } from "../../gate";
import { nextHint, nextPlacement } from "../../hint";
import { classify, countSolutions } from "../../drivers";
import { ArrowSudokuCanon, ArrowSudokuModel, buildArrowBoard } from ".";
import { cageSupport, withArrows } from "../sudoku/units";
import { SUDOKU_GEOMETRY } from "../sudoku/board";

const doc = (name: string) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../../../../docs/arrow-sudoku/${name}`, import.meta.url)), "utf8"));
const sample = (i: number): ArrowSudokuCanon => doc(`arrow-sudoku-board-${i}.canon.json`);
const answer = (i: number): number[][] => doc(`arrow-sudoku-board-${i}.solution.json`).hints;
const SAMPLES = [1, 2, 3];
const bits = (...ds: number[]) => ds.reduce((m, d) => m | (1 << d), 0);
const ALL = bits(1, 2, 3, 4, 5, 6, 7, 8, 9);
const support = (cells: number[], dom = new Array(81).fill(ALL)) =>
  cageSupport(withArrows(SUDOKU_GEOMETRY, [cells]).cages![0], dom);

describe("arrow support", () => {
  it("bounds the circle from below and the arrow from above", () => {
    // R1C1 = R1C2 + R1C3 + R1C4, all different: at least 1 + 2 + 3.
    expect(support([0, 1, 2, 3])).toEqual([bits(6, 7, 8, 9), ...Array(3).fill(bits(1, 2, 3, 4, 5, 6))]);
  });

  it("lets digits repeat across cells that share no unit", () => {
    // Circle R1C1, arrow R3C3 (its box) and R4C4: 1 + 1 = 2 fits.
    const dom = new Array(81).fill(ALL);
    dom[0] = bits(2);
    expect(support([0, 20, 30], dom)).toEqual([bits(2), bits(1), bits(1)]);
  });

  it("treats a one-cell arrow as equal digits, impossible inside a unit", () => {
    expect(support([20, 30])).toEqual([ALL, ALL]); // R3C3, R4C4
    expect(support([0, 1])).toBeNull();
  });

  it("agrees with brute force on random domains", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (const cells of [[0, 1, 10], [20, 30, 40, 41], [30, 20, 19]]) {
      for (let t = 0; t < 60; t++) {
        const dom = new Array(81).fill(0).map(() => (rnd() < 0.5 ? ALL : 1022) & Math.floor(rnd() * 1024) & ALL);
        const cage = withArrows(SUDOKU_GEOMETRY, [cells]).cages![0];
        const want = cells.map(() => 0);
        const rec = (vals: number[]) => {
          const i = vals.length;
          if (i === cells.length) {
            if (vals[0] === vals.slice(1).reduce((a, b) => a + b, 0)) vals.forEach((v, j) => (want[j] |= 1 << v));
            return;
          }
          for (let v = 1; v <= 9; v++) {
            if (dom[cells[i]] & (1 << v) && !vals.some((w, j) => w === v && cage.peer[i][j])) rec([...vals, v]);
          }
        };
        rec([]);
        expect(cageSupport(cage, dom)).toEqual(want[0] === 0 ? null : want);
      }
    }
  });
});

describe("arrow sudoku gate", () => {
  it("proves every sample unique, and not without its arrows", () => {
    for (const i of SAMPLES) {
      const result = gate(72, sample(i))!;
      expect(result.verdict, `sample ${i}`).toBe("unique");
      expect((result.solution as { hints: number[][] }).hints).toEqual(answer(i));
      expect(countSolutions(ArrowSudokuModel.fromCanon({ ...sample(i), arrows: [] }), 2)).toBe(2);
    }
  });

  it("finds no solution when a circle can't be reached", () => {
    const canon = sample(1);
    canon.hints[3][6] = 1; // the circle of a three-cell arrow
    expect(classify(ArrowSudokuModel.fromCanon(canon))).toBe("none");
  });
});

describe("arrow sudoku hints", () => {
  it("fills a circle once its arrow is full", () => {
    const board = buildArrowBoard(sample(1), { "3,7": 2, "2,8": 4 });
    expect(board.candidates[7 * 9 + 4]).toEqual([6]);
  });

  it("walks every sample from empty to solved, every step correct", () => {
    for (const i of SAMPLES) {
      const canon = sample(i);
      const sol = answer(i);
      const values: Record<string, number> = {};
      const open = canon.hints.flat().filter((v) => v === 0).length;
      for (let k = 0; k < open; k++) {
        const step = nextPlacement(72, canon, values);
        expect(step, `sample ${i} stuck after ${k} placements`).not.toBeNull();
        const { cell, value } = step!.placement!;
        const [r, c] = [Math.floor(cell / 9), cell % 9];
        expect(value, `sample ${i} R${r + 1}C${c + 1}`).toBe(sol[r][c]);
        values[`${c},${r}`] = value;
      }
      expect(nextHint(72, canon, values)).toBeNull();
    }
  });
});
