import { describe, expect, it } from "vitest";
import { validateChainBlock } from "../../../../frontend/src/components/chainBlockRules";
import { groupsOf } from "../../sat/classify";
import { agreesWithBruteForce, allGrids } from "../../testing/bruteForce";
import { gateSolvesSamples } from "../../testing/samples";
import { neighbours, toRows } from "../shading/rooms";
import { classifyChainBlock, shapeName } from "./sat";

/** The shadings that fit clues of some kind, with their blocks. */
function fitting(rows: number, cols: number) {
  const near = neighbours(rows, cols);
  return allGrids(rows, cols).flatMap((states) => {
    const blocks = groupsOf(states.flat().flatMap((v, x) => (v ? [x] : [])), (x) => near[x]);
    const cells = toRows(near.map((_, x) => (blocks.some((block) => block[0] === x) ? -1 : 0)), cols);
    return blocks.length > 1 && validateChainBlock({ cells }, states) ? [{ states, blocks }] : [];
  });
}

describe("Chain Block", () => {
  it("names a shape the same however it lies", () => {
    expect(shapeName([0, 1, 2, 5], 5)).toBe(shapeName([1, 6, 11, 10], 5));
    expect(shapeName([0, 1, 2, 5], 5)).not.toBe(shapeName([0, 1, 2, 6], 5));
  });

  const sizes = [[3, 3], [3, 4], [2, 6]].map(([rows, cols]) => ({ rows, cols, all: fitting(rows, cols) }));

  agreesWithBruteForce("random boards", { boards: 1500, seed: 51 }, classifyChainBlock, ({ rand, pick }) => {
    const { rows, cols, all } = sizes[pick(3)];
    const flat = new Array<number>(rows * cols).fill(0);
    const unknown = [0, 0.2, 0.5][pick(3)];
    for (const block of all[pick(all.length)].blocks) {
      flat[block[pick(block.length)]] = rand() < unknown ? -1 : rand() < 0.1 ? 1 + pick(5) : block.length;
    }
    const canon = { cells: toRows(flat, cols) };
    const clues = flat.flatMap((v, x) => (v ? [x] : []));
    const answers = all.filter(
      ({ states, blocks }) =>
        blocks.length === clues.length &&
        clues.every((x) => states[Math.floor(x / cols)][x % cols] === 1) &&
        validateChainBlock(canon, states),
    );
    return { canon, answers: answers.map(({ states }) => ({ states })) };
  });

  gateSolvesSamples(51, "chain-block");
});
