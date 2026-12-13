import { describe, it, expect } from "vitest";
import sample from "../../../../docs/diagonal-sudoku/diagonal-sudoku-board-1.canon.json";
import { DiagonalSudokuCanon } from "../types/canon";
import { DIAGONAL_DIMS, diagonalRepeatedGivens, onDiagonal } from "./diagonalSudokuRules";
import { conflictCells, peerMap } from "./sudokuRules";

const clone = (): DiagonalSudokuCanon => JSON.parse(JSON.stringify(sample));
const empty = () => Array.from({ length: 9 }, () => Array(9).fill(0));

describe("diagonal sudoku rules", () => {
  it("the sample has no repeated givens", () => {
    expect(diagonalRepeatedGivens(clone()).size).toBe(0);
  });

  it("puts the diagonals in a cell's peers", () => {
    const peers = peerMap(DIAGONAL_DIMS);
    // (0,0) sees (8,8) along the main diagonal; (4,4) sees both diagonals' ends.
    expect(peers.get("0,0")!.has("8,8")).toBe(true);
    expect(peers.get("4,4")!.has("0,8")).toBe(true);
    expect(peers.get("4,4")!.has("8,0")).toBe(true);
    // An off-diagonal cell only has its row, column and box: 20 peers.
    expect(peers.get("1,0")!.size).toBe(20);
    expect(peers.get("0,0")!.size).toBe(20 + 6);
  });

  it("flags a digit repeated on a diagonal, not just in rows, columns and boxes", () => {
    const grid = empty();
    grid[0][0] = 5;
    grid[8][8] = 5;
    expect(conflictCells(DIAGONAL_DIMS, grid)).toEqual(new Set(["0,0", "8,8"]));
    // The same pair is no conflict in a plain sudoku.
    expect(conflictCells({ roomWidth: 3, roomHeight: 3, size: 9 }, grid).size).toBe(0);
    const anti = empty();
    anti[0][8] = 3;
    anti[6][2] = 3;
    expect(conflictCells(DIAGONAL_DIMS, anti)).toEqual(new Set(["8,0", "2,6"]));
  });

  it("knows the diagonal cells", () => {
    let count = 0;
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (onDiagonal(r, c)) count++;
    expect(count).toBe(17);
  });
});
