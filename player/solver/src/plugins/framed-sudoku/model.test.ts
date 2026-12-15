import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gate } from "../../gate";
import { nextHint, nextPlacement } from "../../hint";
import { classify } from "../../drivers";
import { FramedSudokuCanon, FramedSudokuModel, buildFramedBoard, framedCageList } from ".";
import { cageSupport, withCages } from "../sudoku/units";
import { SUDOKU_GEOMETRY } from "../sudoku/board";

const doc = (name: string) =>
  JSON.parse(
    readFileSync(fileURLToPath(new URL(`../../../../../docs/framed-sudoku/${name}`, import.meta.url)), "utf8")
  );
const sample = (i: number): FramedSudokuCanon => doc(`framed-sudoku-board-${i}.canon.json`);
const answer = (i: number): number[][] => doc(`framed-sudoku-board-${i}.solution.json`).hints;
const SAMPLES = [1, 2, 3, 4, 5, 6, 7];
const bits = (...ds: number[]) => ds.reduce((m, d) => m | (1 << d), 0);
const ALL = bits(1, 2, 3, 4, 5, 6, 7, 8, 9);

describe("cageSupport", () => {
  it("keeps the digits of the sums that fit, distinct where cells share a unit", () => {
    // (0,0),(0,1): same row, sum 3 -> {1,2} only.
    const geo = withCages(SUDOKU_GEOMETRY, [{ cells: [0, 1], sum: 3 }]);
    const dom = new Array(81).fill(ALL);
    expect(cageSupport(geo.cages![0], dom)).toEqual([bits(1, 2), bits(1, 2)]);
  });

  it("lets digits repeat across cells that share no unit", () => {
    // (2,2),(3,3) share no row, column or box: sum 2 is 1+1.
    const geo = withCages(SUDOKU_GEOMETRY, [{ cells: [20, 30], sum: 2 }]);
    const dom = new Array(81).fill(ALL);
    expect(cageSupport(geo.cages![0], dom)).toEqual([bits(1), bits(1)]);
  });

  it("returns null when no assignment reaches the sum", () => {
    const geo = withCages(SUDOKU_GEOMETRY, [{ cells: [0, 1], sum: 18 }]);
    expect(cageSupport(geo.cages![0], new Array(81).fill(ALL))).toBeNull();
  });
});

describe("framed sudoku gate", () => {
  it("proves every sample unique, with the CP-SAT answer", () => {
    for (const i of SAMPLES) {
      const result = gate(65, sample(i))!;
      expect(result.verdict, `sample ${i}`).toBe("unique");
      expect((result.solution as { hints: number[][] }).hints).toEqual(answer(i));
    }
  });

  it("finds no solution when givens overshoot a cage", () => {
    const canon = sample(1);
    canon.hints[0][1] = 9; // the 12-cage (0,0)=8,(0,1): 8 + 9 = 17
    expect(classify(FramedSudokuModel.fromCanon(canon))).toBe("none");
  });

  it("lists every cage with its sum", () => {
    const cages = framedCageList(sample(1));
    expect(cages).toHaveLength(36);
    expect(cages[0]).toEqual({ cells: [0, 1], sum: 12 });
    expect(cages.reduce((t, c) => t + c.sum, 0)).toBe(405);
  });
});

describe("framed sudoku hints", () => {
  it("a cage's last empty cell takes the rest of its sum", () => {
    const board = buildFramedBoard(sample(1), {});
    // The 12-cage (0,0)=8,(0,1): (0,1) is 4.
    expect(board.candidates[1]).toEqual([4]);
  });

  it("walks every sample from empty to solved, every step correct", () => {
    for (const i of SAMPLES) {
      const canon = sample(i);
      const sol = answer(i);
      const values: Record<string, number> = {};
      const open = canon.hints.flat().filter((v) => v === 0).length;
      for (let k = 0; k < open; k++) {
        const step = nextPlacement(65, canon, values);
        expect(step, `sample ${i} stuck after ${k} placements`).not.toBeNull();
        const { cell, value } = step!.placement!;
        const [r, c] = [Math.floor(cell / 9), cell % 9];
        expect(value, `sample ${i} R${r + 1}C${c + 1}`).toBe(sol[r][c]);
        values[`${c},${r}`] = value;
      }
      expect(nextHint(65, canon, values)).toBeNull();
    }
  });
});
