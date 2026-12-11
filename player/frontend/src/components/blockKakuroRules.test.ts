import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BlockKakuroCanon } from "../types/canon";
import { analyzeBlocks, blocksSolved, blockKakuroFormatProblems, sumRange, blockKeys } from "./blockKakuroRules";

const example = JSON.parse(
  readFileSync(join(__dirname, "../../../../docs/block-kakuro/block-kakuro-example.canon.json"), "utf8")
) as BlockKakuroCanon;

// The magazine's worked answer: rows 9 7 / 8 9 7 5 / 8 6 7 / 2 3 1.
const SOLUTION: Record<string, number> = {
  "1,1": 9, "2,1": 7,
  "1,2": 8, "2,2": 9, "3,2": 7, "4,2": 5,
  "2,3": 8, "3,3": 6, "4,3": 7,
  "2,4": 2, "3,4": 3, "4,4": 1,
};

describe("block kakuro rules", () => {
  it("lists a block's cells as col,row keys", () => {
    expect(blockKeys({ top: 2, left: 2, rows: 2, cols: 2, sum: 30 })).toEqual(["2,2", "3,2", "2,3", "3,3"]);
  });

  it("solves the worked example, overlap counted in both blocks", () => {
    expect(blocksSolved(example.blocks, SOLUTION)).toBe(true);
    expect(analyzeBlocks(example.blocks, SOLUTION).blockErrors.size).toBe(0);
    expect(blocksSolved(example.blocks, { ...SOLUTION, "3,3": 5 })).toBe(false);
  });

  it("flags repeats, full wrong sums and overshoots, not partial blocks", () => {
    const partial = { "2,2": 9, "3,2": 7 };
    expect(analyzeBlocks(example.blocks, partial).blockErrors.size).toBe(0);
    const repeat = analyzeBlocks(example.blocks, { "2,2": 9, "3,3": 9 });
    expect([...repeat.blockErrors]).toEqual([0]);
    expect([...repeat.cellErrors].sort()).toEqual(["2,2", "3,3"]);
    // Block 2 (sum 17): 9 + 9 in different cells repeats; 9 + 8 + 1 = 18 overshoots.
    expect([...analyzeBlocks(example.blocks, { "3,3": 9, "4,3": 8, "3,4": 1 }).blockErrors]).toEqual([1]);
    const wrong = { ...SOLUTION, "4,4": 2, "4,3": 6 };
    expect(analyzeBlocks(example.blocks, wrong).blockErrors.has(1)).toBe(true);
  });

  it("gives the sum range of n different digits", () => {
    expect(sumRange(1)).toEqual([1, 9]);
    expect(sumRange(4)).toEqual([10, 30]);
    expect(sumRange(9)).toEqual([45, 45]);
  });

  it("lists format problems", () => {
    expect(blockKakuroFormatProblems(example.cells, example.blocks)).toEqual([]);
    const texts = (blocks: Parameters<typeof blockKakuroFormatProblems>[1]) =>
      blockKakuroFormatProblems(example.cells, blocks).map((p) => p.text);
    expect(texts([{ top: 3, left: 3, rows: 2, cols: 3, sum: 17 }])).toEqual(["Block at R4C4 runs off the grid"]);
    expect(texts([{ top: 1, left: 2, rows: 2, cols: 2, sum: 20 }])).toEqual(["Block at R2C3 covers clue cell R2C4"]);
    expect(texts([{ top: 2, left: 2, rows: 2, cols: 2, sum: null }])).toEqual(["Block at R3C3 has no sum"]);
    expect(texts([{ top: 2, left: 2, rows: 2, cols: 2, sum: 31 }])).toEqual([
      "Block at R3C3: 4 different digits can't add up to 31",
    ]);
    expect(
      texts([
        { top: 3, left: 3, rows: 2, cols: 2, sum: 17 },
        { top: 4, left: 2, rows: 1, cols: 3, sum: 6 },
      ])
    ).toEqual(["Block at R5C3 ends in the same cell as block 1"]);
  });
});
