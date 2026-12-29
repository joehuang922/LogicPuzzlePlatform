import { describe } from "vitest";
import { agreesWithBruteForce, allGrids, cellsOf, onePiece } from "../../testing/bruteForce";
import { colorAt, randomCircles } from "../../testing/circles";
import { gateSolvesSamples } from "../../testing/samples";
import { classifyTetroChainK } from "./sat";

/** The orthogonally joined groups of shaded cells. */
function groups(states: number[][]): number[][][] {
  const left = cellsOf(states, (v) => v === 1);
  const out: number[][][] = [];
  while (left.length > 0) {
    const group = [left.pop()!];
    for (const [r, c] of group) {
      for (let i = left.length - 1; i >= 0; i--) {
        if (Math.abs(left[i][0] - r) + Math.abs(left[i][1] - c) === 1) group.push(...left.splice(i, 1));
      }
    }
    out.push(group);
  }
  return out;
}

/** The squared distances between a tetromino's cells tell the five shapes apart. */
const shape = (cells: number[][]) =>
  cells.flatMap(([r, c], i) => cells.slice(0, i).map(([y, x]) => (r - y) ** 2 + (c - x) ** 2)).sort((a, b) => a - b).join();

function fits(states: number[][]): boolean {
  const shaded = cellsOf(states, (v) => v === 1);
  if (shaded.length === 0 || shaded.length % 4 > 0 || !onePiece(shaded, true)) return false;
  const all = groups(states);
  if (all.some((group) => group.length !== 4)) return false;
  return all.every((a, i) =>
    all.slice(0, i).every((b) => {
      const touch = a.some(([r, c]) => b.some(([y, x]) => Math.abs(r - y) <= 1 && Math.abs(c - x) <= 1));
      return !touch || shape(a) !== shape(b);
    }),
  );
}

describe("Tetro Chain K", () => {
  const sizes = [[4, 4], [3, 5], [2, 8]].map(([height, width]) => ({ height, width, fitting: allGrids(height, width).filter(fits) }));

  agreesWithBruteForce("random boards", { boards: 1500, seed: 50 }, classifyTetroChainK, (dice) => {
    const { height, width, fitting } = sizes[dice.pick(sizes.length)];
    const circles = randomCircles(fitting[dice.pick(fitting.length)], [0.1, 0.2, 0.4][dice.pick(3)], 0.05, dice);
    const answers = fitting.filter((states) => circles.every(({ dr, dc, color }) => colorAt(states, dr, dc) === color));
    return { canon: { width, height, circles }, answers: answers.map((states) => ({ states })) };
  });

  gateSolvesSamples(50, "tetro-chain-k", ({ cells }) => ({ states: cells }));
});
