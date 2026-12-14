import { describe, it, expect } from "vitest";
import sample from "../../../../docs/joint-sudoku/joint-sudoku-board-1.canon.json";
import { PuzzleDefinition } from "../types/puzzle";
import { jointSudokuExtractor } from "./jointSudoku";
import { computeJointSudokuProgress } from "../progress/jointSudoku";

const puzzle = { canonRepr: JSON.stringify(sample) } as unknown as PuzzleDefinition;

describe("joint sudoku extractor and progress", () => {
  it("merges givens with the player's digits and keeps notes on empty cells", () => {
    // Board 1, row 0: a given 2, (1..2,0) empty, (3,0) a given 7.
    const answer = jointSudokuExtractor.extract(puzzle, { "1,0": 5, "2,0": 0, "n:2,0:3": 1, "n:1,0:4": 1, "n:3,0:1": 1, "n:2,0:8": 1 }) as {
      hints: number[][];
      notes: number[][][];
    };
    expect(answer.hints).toHaveLength(7);
    expect(answer.hints[0]).toEqual([2, 5, 0, 7, 0, 0, 1]);
    expect(answer.notes[0][2]).toEqual([3]);
    expect(answer.notes[0][1]).toEqual([]);
    expect(answer.notes[0][3]).toEqual([]);
  });

  it("counts filled empty cells", () => {
    const empty = sample.hints.flat().filter((v) => v === 0).length;
    expect(computeJointSudokuProgress.compute(puzzle, {})).toBe(0);
    expect(computeJointSudokuProgress.compute(puzzle, { "1,0": 5, "n:2,0:3": 1 })).toBeCloseTo(100 / empty);
  });
});
