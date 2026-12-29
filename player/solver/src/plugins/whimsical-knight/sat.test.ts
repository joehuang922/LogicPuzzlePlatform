import { describe, expect, it } from "vitest";
import { validateWhimsicalKnight } from "../../../../frontend/src/components/whimsicalKnightRules";
import { agreesWithBruteForce } from "../../testing/bruteForce";
import { gateSolvesSamples } from "../../testing/samples";
import { classifyWhimsicalKnight, crosses } from "./sat";

type Segment = [number[], number[]];
const before = (a: number[], b: number[]) => a[0] - b[0] || a[1] - b[1];

/** Every loop on the dots that never crosses itself, its segments in the answer's order. */
function allLoops(rows: number, cols: number): Segment[][] {
  const steps = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const loops: Segment[][] = [];
  const walk = (path: number[][], drawn: Segment[]) => {
    const [start, here] = [path[0], path[path.length - 1]];
    for (const [dr, dc] of steps) {
      const next = [here[0] + dr, here[1] + dc];
      if (next[0] < 0 || next[1] < 0 || next[0] >= rows || next[1] >= cols || before(next, start) < 0) continue;
      const segment = [here, next].sort(before) as Segment;
      if (drawn.some((other) => crosses(other, segment))) continue;
      if (before(next, start) === 0) {
        // Each loop once, not once each way round.
        if (path.length > 2 && before(path[1], here) < 0) loops.push([...drawn, segment].sort((a, b) => before(a[0], b[0]) || before(a[1], b[1])));
      } else if (!path.some((dot) => before(dot, next) === 0)) walk([...path, next], [...drawn, segment]);
    }
  };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) walk([[r, c]], []);
  return loops;
}

describe("Whimsical Knight", () => {
  it("knows which segments cross", () => {
    expect(crosses([[0, 0], [1, 2]], [[0, 1], [1, 1]])).toBe(true);
    expect(crosses([[0, 0], [1, 2]], [[1, 0], [0, 2]])).toBe(true);
    expect(crosses([[0, 0], [1, 2]], [[1, 2], [2, 4]])).toBe(false);
    expect(crosses([[0, 0], [1, 2]], [[0, 0], [2, 1]])).toBe(false);
  });

  const sizes = [[3, 3], [3, 4]].map(([rows, cols]) => ({ rows, cols, loops: allLoops(rows, cols) }));

  agreesWithBruteForce("random boards", { boards: 1500, seed: 37 }, classifyWhimsicalKnight, ({ rand, pick }) => {
    const { rows, cols, loops } = sizes[pick(2)];
    const loop = loops[pick(loops.length)];
    const empty = { rows, cols, circles: [], squares: [] };
    const gray = Array.from({ length: rows - 1 }, () => Array.from({ length: cols - 1 }, () => Number(rand() < 0.15)));
    const circles: { dr: number; dc: number }[] = [];
    const squares: { dr: number; dc: number }[] = [];
    // Clues the loop meets, a few of them any clue at all.
    const share = [0.25, 0.5, 0.8][pick(3)];
    for (let dr = 0; dr < 2 * rows - 1; dr++) {
      for (let dc = 0; dc < 2 * cols - 1; dc++) {
        if ((dr % 2 === 1 && dc % 2 === 1) || rand() >= share) continue;
        const clue = { dr, dc };
        const none = { ...empty, gray: gray.map((row) => row.map(() => 0)) };
        const stray = rand() < 0.03;
        if (stray || validateWhimsicalKnight({ ...none, circles: [clue] }, loop as never)) circles.push(clue);
        else if (dr % 2 === 0 && dc % 2 === 0 && validateWhimsicalKnight({ ...none, squares: [clue] }, loop as never)) squares.push(clue);
      }
    }
    const canon = { rows, cols, gray, circles, squares };
    return { canon, answers: loops.filter((segments) => validateWhimsicalKnight(canon, segments as never)).map((segments) => ({ segments })) };
  });

  gateSolvesSamples(37, "whimsical-knight");
});
