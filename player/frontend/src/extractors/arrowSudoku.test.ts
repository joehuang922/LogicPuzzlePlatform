import { describe, it, expect } from "vitest";
import sample from "../../../../docs/arrow-sudoku/arrow-sudoku-board-1.canon.json";
import { PuzzleDefinition } from "../types/puzzle";
import { arrowSudokuExtractor } from "./arrowSudoku";
import { computeArrowSudokuProgress } from "../progress/arrowSudoku";

const puzzle = { canonRepr: JSON.stringify(sample) } as unknown as PuzzleDefinition;

describe("arrow sudoku extractor and progress", () => {
  it("merges givens with the player's digits and keeps notes on empty cells", () => {
    // Column 3 of row 0 is a given 9 in board 1; columns 0-2 are empty.
    const answer = arrowSudokuExtractor.extract(puzzle, { "1,0": 5, "3,0": 2, "2,0": 0, "n:2,0:6": 1, "n:1,0:4": 1 }) as {
      hints: number[][];
      notes: number[][][];
    };
    expect(answer.hints[0].slice(0, 4)).toEqual([0, 5, 0, 9]);
    expect(answer.notes[0][2]).toEqual([6]);
    expect(answer.notes[0][1]).toEqual([]);
  });

  it("counts filled empty cells", () => {
    const empty = sample.hints.flat().filter((v) => v === 0).length;
    expect(computeArrowSudokuProgress.compute(puzzle, {})).toBe(0);
    expect(computeArrowSudokuProgress.compute(puzzle, { "1,0": 5, "n:2,0:6": 1 })).toBeCloseTo(100 / empty);
  });
});
