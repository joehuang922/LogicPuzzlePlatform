import { describe, it, expect } from "vitest";
import sample from "../../../../docs/zigzag-sudoku/zigzag-sudoku-board-1.canon.json";
import { PuzzleDefinition } from "../types/puzzle";
import { zigzagSudokuExtractor } from "./zigzagSudoku";
import { computeZigzagSudokuProgress } from "../progress/zigzagSudoku";

const puzzle = { canonRepr: JSON.stringify(sample) } as unknown as PuzzleDefinition;

describe("zigzag sudoku extractor and progress", () => {
  it("merges givens with the player's digits and keeps notes on empty cells", () => {
    // (1,0) is empty in board 1, (0,0) a given 8.
    const answer = zigzagSudokuExtractor.extract(puzzle, { "1,0": 5, "2,0": 0, "n:2,0:6": 1, "n:1,0:4": 1 }) as {
      hints: number[][];
      notes: number[][][];
    };
    expect(answer.hints[0].slice(0, 3)).toEqual([8, 5, 0]);
    expect(answer.notes[0][2]).toEqual([6]);
    expect(answer.notes[0][1]).toEqual([]);
  });

  it("counts filled empty cells", () => {
    const empty = sample.hints.flat().filter((v) => v === 0).length;
    expect(computeZigzagSudokuProgress.compute(puzzle, {})).toBe(0);
    expect(computeZigzagSudokuProgress.compute(puzzle, { "1,0": 5, "n:2,0:6": 1 })).toBeCloseTo(100 / empty);
  });
});
