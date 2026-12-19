import { describe, it, expect } from "vitest";
import sample from "../../../../docs/diff-1-sudoku/diff-1-sudoku-board-1.canon.json";
import { PuzzleDefinition } from "../types/puzzle";
import { diffOneSudokuExtractor } from "./diffOneSudoku";
import { computeDiffOneSudokuProgress } from "../progress/diffOneSudoku";

const puzzle = { canonRepr: JSON.stringify(sample) } as unknown as PuzzleDefinition;

describe("diff-1 sudoku extractor and progress", () => {
  it("merges givens with the player's digits and keeps notes on empty cells", () => {
    // (0,0) is a given 2 in board 1; (1,0) and (2,0) are empty.
    const answer = diffOneSudokuExtractor.extract(puzzle, { "1,0": 9, "2,0": 0, "n:2,0:6": 1, "n:1,0:4": 1 }) as {
      hints: number[][];
      notes: number[][][];
    };
    expect(answer.hints[0].slice(0, 3)).toEqual([2, 9, 0]);
    expect(answer.notes[0][2]).toEqual([6]);
    expect(answer.notes[0][1]).toEqual([]);
  });

  it("counts filled empty cells", () => {
    const empty = sample.hints.flat().filter((v) => v === 0).length;
    expect(computeDiffOneSudokuProgress.compute(puzzle, {})).toBe(0);
    expect(computeDiffOneSudokuProgress.compute(puzzle, { "1,0": 9, "n:2,0:6": 1 })).toBeCloseTo(100 / empty);
  });
});
