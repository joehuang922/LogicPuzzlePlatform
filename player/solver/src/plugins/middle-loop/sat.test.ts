import { describe, expect, it } from "vitest";
import { validateMiddleLoop } from "../../../../frontend/src/components/middleLoopRules";
import { gate } from "../../gate";
import { agreesWithBruteForce } from "../../testing/bruteForce";
import { Loop, allLoops, edgesOf } from "../../testing/loops";
import { gateSolvesSamples, samples } from "../../testing/samples";
import { LoopSolution } from "../loop/segments";
import { classifyMiddleLoop } from "./sat";

/** The middles of a loop's straight parts, in doubled coordinates: between one turn and the next. */
function middles(loop: Loop): string[] {
  const n = loop.length;
  const turns = loop.filter(([r, c], i) => {
    const [pr, pc] = loop[(i + n - 1) % n];
    const [nr, nc] = loop[(i + 1) % n];
    return pr + nr !== 2 * r || pc + nc !== 2 * c;
  });
  return turns.map(([r, c], i) => {
    const [y, x] = turns[(i + 1) % turns.length];
    return `${r + y + 1},${c + x + 1}`;
  });
}

const dotsOf = (at: string[]) => at.map((s) => ({ dr: Number(s.split(",")[0]), dc: Number(s.split(",")[1]) }));

describe("Middle Loop", () => {
  const sizes = [[3, 3], [3, 4], [4, 3], [4, 4], [4, 5], [5, 4], [2, 6]].map(([height, width]) => ({
    height,
    width,
    loops: allLoops(height, width).map((loop) => ({ solution: edgesOf(height, width, loop), middles: new Set(middles(loop)) })),
  }));

  agreesWithBruteForce("random boards", { boards: 3000, seed: 76, least: 200 }, classifyMiddleLoop, ({ rand, pick }) => {
    const { height, width, loops } = sizes[pick(sizes.length)];
    // Dots off one loop, now and then with a misread one.
    const share = [0.2, 0.5, 1][pick(3)];
    const at = new Set([...loops[pick(loops.length)].middles].filter(() => rand() < share));
    if (rand() < 0.25) {
      const [dr, dc] = [1 + pick(2 * height - 1), 1 + pick(2 * width - 1)];
      if (dr % 2 === 1 || dc % 2 === 1) at.add(`${dr},${dc}`);
    }
    return {
      canon: { width, height, dots: dotsOf([...at]) },
      answers: loops.filter((loop) => [...at].every((dot) => loop.middles.has(dot))).map(({ solution }) => solution),
    };
  });

  gateSolvesSamples(76, "middle-loop");

  it("gives answers the web board accepts", () => {
    for (const { canon } of samples("middle-loop")) {
      expect(validateMiddleLoop(canon, (gate(76, canon)!.solution as LoopSolution).edges)).toBe(true);
    }
  });

  it("solves the rule sheet's example", () => {
    const at = "1,2 1,11 4,5 5,1 5,9 7,4 7,8 7,13 8,7 8,9 9,6 10,5 11,6 11,10 13,4 13,11";
    expect(gate(76, { width: 7, height: 7, dots: dotsOf(at.split(" ")) })).toEqual({
      verdict: "unique",
      solution: {
        edges: {
          h: [[1, 0, 1, 0, 1, 1], [0, 0, 0, 0, 1, 0], [0, 0, 0, 1, 1, 0], [0, 1, 0, 1, 0, 0], [1, 0, 1, 0, 1, 0],
            [1, 0, 1, 0, 1, 0], [1, 1, 1, 0, 1, 1]],
          v: [[1, 1, 1, 1, 1, 0, 1], [1, 1, 1, 1, 0, 1, 1], [1, 1, 1, 0, 0, 0, 1], [1, 0, 0, 1, 1, 0, 1],
            [0, 1, 1, 0, 0, 1, 1], [1, 0, 0, 1, 1, 0, 1]],
        },
      },
    });
  });
});
