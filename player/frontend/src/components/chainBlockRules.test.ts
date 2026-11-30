import { describe, it, expect } from "vitest";
import { ChainBlockCanon } from "../types/canon";
import p1 from "../../../../docs/chain-block/board-chain-block-1.canon.json";
import p1Solution from "../../../../docs/chain-block/board-chain-block-1.solution.json";
import p2 from "../../../../docs/chain-block/board-chain-block-2.canon.json";
import p2Solution from "../../../../docs/chain-block/board-chain-block-2.solution.json";
import p3 from "../../../../docs/chain-block/board-chain-block-3.canon.json";
import p3Solution from "../../../../docs/chain-block/board-chain-block-3.solution.json";
import {
  DOT,
  SHADED,
  UNSET,
  blocks,
  brokenCells,
  chainBlockFormatProblems,
  chainBlockProgress,
  chainBlockWarnings,
  chainIds,
  chainTwins,
  emptyStates,
  fromValues,
  shapeKey,
  toValues,
  validateChainBlock,
} from "./chainBlockRules";

const samples: [ChainBlockCanon, number[][]][] = [
  [p1 as ChainBlockCanon, p1Solution.states],
  [p2 as ChainBlockCanon, p2Solution.states],
  [p3 as ChainBlockCanon, p3Solution.states],
];
const copy = (g: number[][]) => g.map((row) => [...row]);
/** A solution with every unshaded cell dotted. */
const dotted = (g: number[][]) => g.map((row) => row.map((v) => (v === SHADED ? SHADED : DOT)));

describe("chain block rules", () => {
  it("accepts every sample's solution", () => {
    for (const [canon, sol] of samples) {
      expect(validateChainBlock(canon, copy(sol))).toBe(true);
      expect(brokenCells(canon, dotted(sol)).size).toBe(0);
    }
  });

  it("rejects an empty board and a solution with one cell changed", () => {
    const [canon, sol] = samples[0];
    expect(validateChainBlock(canon, emptyStates(canon))).toBe(false);
    for (let r = 0; r < sol.length; r++) {
      for (let c = 0; c < sol[0].length; c++) {
        if (canon.cells[r][c] !== 0) continue;
        const g = copy(sol);
        g[r][c] = g[r][c] === SHADED ? UNSET : SHADED;
        expect(validateChainBlock(canon, g)).toBe(false);
      }
    }
  });

  it("treats clue cells as shaded whatever the states say", () => {
    const [canon, sol] = samples[2];
    const g = sol.map((row, r) => row.map((v, c) => (canon.cells[r][c] !== 0 ? UNSET : v)));
    expect(validateChainBlock(canon, g)).toBe(true);
  });

  it("round-trips player values without clue cells", () => {
    const [canon, sol] = samples[1];
    const values = toValues(canon, dotted(sol));
    expect(values["0,0"]).toBeUndefined(); // the '?' clue at R1C1
    expect(fromValues(canon, values)).toEqual(dotted(sol));
    expect(fromValues(canon, { "0,0": DOT, "1,0": SHADED, "99,0": SHADED })[0].slice(0, 2)).toEqual([SHADED, SHADED]);
  });

  it("canonicalises shapes over rotations and reflections, not sizes", () => {
    const L: [number, number][] = [[0, 0], [1, 0], [2, 0], [2, 1]];
    const J: [number, number][] = [[5, 5], [5, 6], [5, 7], [4, 7]];
    const T: [number, number][] = [[0, 0], [0, 1], [0, 2], [1, 1]];
    expect(shapeKey(L)).toBe(shapeKey(J));
    expect(shapeKey(L)).not.toBe(shapeKey(T));
    expect(shapeKey([[0, 0], [0, 1]])).toBe(shapeKey([[3, 3], [4, 3]]));
    expect(shapeKey([[0, 0], [0, 1]])).not.toBe(shapeKey([[0, 0], [0, 1], [0, 2]]));
  });

  it("finds chains and twins through corners", () => {
    // Three dominoes in a diagonal staircase: one chain, all the same shape.
    const s = [
      [1, 1, 0, 0, 0],
      [0, 0, 1, 1, 0],
      [0, 0, 0, 0, 1],
      [0, 0, 0, 0, 1],
    ];
    const bs = blocks(s);
    expect(bs.length).toBe(3);
    expect(new Set(chainIds(bs)).size).toBe(1);
    expect(chainTwins(bs).length).toBe(3);
  });

  it("allows the same shape in different chains", () => {
    const canon: ChainBlockCanon = { cells: [[1, 0, 0, 0, 1], [0, 1, 0, 1, 0]] };
    const s = [
      [SHADED, DOT, DOT, DOT, SHADED],
      [DOT, SHADED, DOT, SHADED, DOT],
    ];
    expect(validateChainBlock({ cells: [[1, 0, 0, 0, 1], [0, 2, 0, 2, 0]] }, s)).toBe(false); // 2s are size 1
    // Two chains of a monomino pair each: the pairs repeat the shape inside a chain.
    expect(validateChainBlock(canon, s)).toBe(false);
    // One monomino and one domino per chain: fine.
    const canon2: ChainBlockCanon = { cells: [[1, 0, 0, 0, 1], [0, -1, 0, -1, 0]] };
    const s2 = [
      [SHADED, DOT, DOT, DOT, SHADED],
      [DOT, SHADED, DOT, SHADED, DOT],
      [DOT, SHADED, DOT, SHADED, DOT],
    ];
    expect(validateChainBlock({ cells: [...canon2.cells, [0, 0, 0, 0, 0]] }, s2)).toBe(true);
  });

  it("flags what the decided cells break", () => {
    const canon: ChainBlockCanon = { cells: [[2, 0, 0, 0], [0, 0, 0, 0], [0, 0, -1, 0]] };
    // 2 grown to 3: too big.
    let s = fromValues(canon, { "1,0": SHADED, "2,0": SHADED });
    expect(brokenCells(canon, s).has("0,0")).toBe(true);
    // 2 closed at 1: too small.
    s = fromValues(canon, { "1,0": DOT, "0,1": DOT });
    expect(brokenCells(canon, s).has("0,0")).toBe(true);
    // A clue-less closed block.
    s = fromValues(canon, { "3,0": SHADED, "2,0": DOT, "3,1": DOT });
    expect(brokenCells(canon, s).has("0,3")).toBe(true);
    // Two clues in one block.
    s = fromValues(canon, { "0,1": SHADED, "0,2": SHADED, "1,2": SHADED });
    expect(brokenCells(canon, s).has("2,2")).toBe(true);
    // A closed '?' monomino whose corners are all dotted.
    s = fromValues(canon, { "1,2": DOT, "3,2": DOT, "2,1": DOT, "1,1": DOT, "3,1": DOT });
    expect(brokenCells(canon, s).has("2,2")).toBe(true);
    // Unfinished work breaks nothing.
    expect(brokenCells(canon, emptyStates(canon)).size).toBe(0);
  });

  it("measures progress over non-clue cells", () => {
    const canon: ChainBlockCanon = { cells: [[1, 0], [0, 0]] };
    expect(chainBlockProgress(canon, emptyStates(canon))).toBe(0);
    expect(chainBlockProgress(canon, fromValues(canon, { "1,0": SHADED, "0,1": DOT }))).toBeCloseTo(66.67, 1);
  });

  it("lists format problems and warnings", () => {
    for (const [canon] of samples) {
      expect(chainBlockFormatProblems(canon)).toEqual([]);
      expect(chainBlockWarnings(canon)).toEqual([]);
    }
    expect(chainBlockFormatProblems({ cells: [[0, 0], [0]] }).length).toBe(1);
    expect(chainBlockFormatProblems({ cells: [[-2, 0]] }).length).toBe(1);
    expect(chainBlockWarnings({ cells: [[0, 0]] }).map((p) => p.message)).toEqual(["No clues"]);
    expect(chainBlockWarnings({ cells: [[1, 3]] }).length).toBe(2); // side by side, 3 > board
  });
});
