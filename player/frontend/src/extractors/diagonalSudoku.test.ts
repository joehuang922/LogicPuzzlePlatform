import { describe, it, expect } from "vitest";
import sample from "../../../../docs/diagonal-sudoku/diagonal-sudoku-board-1.canon.json";
import { PuzzleDefinition } from "../types/puzzle";
import { diagonalSudokuExtractor } from "./diagonalSudoku";
import { computeDiagonalSudokuProgress } from "../progress/diagonalSudoku";

const puzzle = { canonRepr: JSON.stringify(sample) } as unknown as PuzzleDefinition;

describe("diagonal sudoku extractor and progress", () => {
  it("merges givens with the player's digits and keeps notes on empty cells", () => {
    // Board 1, row 0: (0..4,0) empty, (5,0) a given 7.
    const answer = diagonalSudokuExtractor.extract(puzzle, { "0,0": 3, "1,0": 0, "n:1,0:9": 1, "n:0,0:4": 1, "n:5,0:1": 1 }) as {
      hints: number[][];
      notes: number[][][];
    };
    expect(answer.hints[0].slice(0, 6)).toEqual([3, 0, 0, 0, 0, 7]);
    expect(answer.notes[0][1]).toEqual([9]);
    expect(answer.notes[0][0]).toEqual([]);
    expect(answer.notes[0][5]).toEqual([]);
  });

  it("counts filled empty cells", () => {
    const empty = sample.hints.flat().filter((v) => v === 0).length;
    expect(computeDiagonalSudokuProgress.compute(puzzle, {})).toBe(0);
    expect(computeDiagonalSudokuProgress.compute(puzzle, { "0,0": 3, "n:1,0:9": 1 })).toBeCloseTo(100 / empty);
  });
});
