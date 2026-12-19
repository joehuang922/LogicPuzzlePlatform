import { describe, it, expect } from "vitest";
import sample from "../../../../docs/calc-sudoku/calc-sudoku-board-1.canon.json";
import { PuzzleDefinition } from "../types/puzzle";
import { calcSudokuExtractor } from "./calcSudoku";
import { computeCalcSudokuProgress } from "../progress/calcSudoku";

const puzzle = { canonRepr: JSON.stringify(sample) } as unknown as PuzzleDefinition;

describe("calc sudoku extractor and progress", () => {
  it("merges givens with the player's digits and keeps notes on empty cells", () => {
    // Board 1, row 0: (4,0) is a given 3, the rest empty.
    const answer = calcSudokuExtractor.extract(puzzle, { "0,0": 5, "1,0": 0, "n:1,0:4": 1, "n:0,0:2": 1, "n:4,0:1": 1 }) as {
      hints: number[][];
      notes: number[][][];
    };
    expect(answer.hints).toHaveLength(9);
    expect(answer.hints[0]).toEqual([5, 0, 0, 0, 3, 0, 0, 0, 0]);
    expect(answer.notes[0][1]).toEqual([4]);
    expect(answer.notes[0][0]).toEqual([]);
    expect(answer.notes[0][4]).toEqual([]);
  });

  it("counts filled empty cells", () => {
    const empty = sample.hints.flat().filter((v) => v === 0).length;
    expect(computeCalcSudokuProgress.compute(puzzle, {})).toBe(0);
    expect(computeCalcSudokuProgress.compute(puzzle, { "0,0": 5, "n:1,0:3": 1 })).toBeCloseTo(100 / empty);
  });
});
