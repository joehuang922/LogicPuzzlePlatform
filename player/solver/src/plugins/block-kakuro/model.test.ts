import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { classify, countSolutions, solve } from "../../drivers";
import { KakuroCanon } from "../kakuro/model";
import { blockKakuroPlugin } from "./index";

const example = JSON.parse(
  readFileSync(join(__dirname, "../../../../../docs/block-kakuro/block-kakuro-example.canon.json"), "utf8")
) as KakuroCanon;

describe("block kakuro solver", () => {
  it("solves the magazine's worked example to its printed answer, uniquely", () => {
    const model = blockKakuroPlugin.buildModel(example);
    expect(classify(model)).toBe("unique");
    const result = solve(model);
    expect(blockKakuroPlugin.serializeSolution!(result!)).toEqual({
      values: [
        [0, 0, 0, 0, 0],
        [0, 9, 7, 0, 0],
        [0, 8, 9, 7, 5],
        [0, 0, 8, 6, 7],
        [0, 0, 2, 3, 1],
      ],
    });
  });

  it("lets a block decide between run-only solutions", () => {
    // One 2-cell run of 3 alone: 1 2 or 2 1. A 1x1 block of 2 on the first cell decides it.
    const cells: KakuroCanon["cells"] = [
      [{ type: "clue" }, { type: "clue" }, { type: "clue" }],
      [{ type: "clue", right: 3 }, { type: "empty" }, { type: "empty" }],
    ];
    expect(countSolutions(blockKakuroPlugin.buildModel({ cells, blocks: [] }), 3)).toBe(2);
    const model = blockKakuroPlugin.buildModel({ cells, blocks: [{ top: 1, left: 1, rows: 1, cols: 1, sum: 2 }] });
    expect(countSolutions(model, 3)).toBe(1);
    expect(solve(model)).toEqual([
      [0, 0, 0],
      [0, 2, 1],
    ]);
  });

  it("finds no solution when a block contradicts the runs", () => {
    const cells: KakuroCanon["cells"] = [
      [{ type: "clue" }, { type: "clue" }, { type: "clue" }],
      [{ type: "clue", right: 3 }, { type: "empty" }, { type: "empty" }],
    ];
    expect(classify(blockKakuroPlugin.buildModel({ cells, blocks: [{ top: 1, left: 1, rows: 1, cols: 2, sum: 4 }] }))).toBe("none");
  });
});
