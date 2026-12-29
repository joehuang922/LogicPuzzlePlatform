import { describe } from "vitest";
import { validateStaringArrows2 } from "../../../../frontend/src/components/staringArrows2Rules";
import { agreesWithBruteForce } from "../../testing/bruteForce";
import { gateSolvesSamples } from "../../testing/samples";
import { classifyStaringArrows2 } from "./sat";

/** Every set of facing pairs, no cell in two of them, that the rules accept. */
function answersOf(cells: number[][]): number[][][] {
  const [rows, cols] = [cells.length, cells[0].length];
  const answers: number[][][] = [];
  const arrows = cells.map((row) => row.map(() => 0));
  const fill = (x: number) => {
    if (x === rows * cols) {
      if (validateStaringArrows2({ cells }, arrows)) answers.push(arrows.map((row) => [...row]));
      return;
    }
    const [r, c] = [Math.floor(x / cols), x % cols];
    fill(x + 1);
    if (cells[r][c] !== -1 || arrows[r][c] !== 0) return;
    for (const [dr, dc, here, there] of [[0, 1, 2, 4], [1, 0, 3, 1]]) {
      for (let far = 1; cells[r + far * dr]?.[c + far * dc] === -1; far++) {
        const [y, w] = [r + far * dr, c + far * dc];
        if (far === 1 || arrows[y][w] !== 0) continue;
        [arrows[r][c], arrows[y][w]] = [here, there];
        fill(x + 1);
        [arrows[r][c], arrows[y][w]] = [0, 0];
      }
    }
  };
  fill(0);
  return answers;
}

describe("Staring Arrows 2", () => {
  agreesWithBruteForce("random boards", { boards: 1500, seed: 60 }, classifyStaringArrows2, ({ rand, pick }) => {
    const [rows, cols] = [[3, 3], [3, 4], [2, 5]][pick(3)];
    const cells = Array.from({ length: rows }, () => Array.from({ length: cols }, () => (rand() < 0.2 ? 5 : -1)));
    const open = answersOf(cells);
    const answer = open[pick(Math.max(1, open.length))];
    const canon = {
      cells: cells.map((row, r) =>
        row.map((v, c) => {
          if (v === -1 || !answer || rand() < 0.15) return v;
          if (rand() < 0.08) return pick(5);
          return [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([y, x]) => answer[y]?.[x] > 0).length;
        }),
      ),
    };
    return { canon, answers: answersOf(canon.cells).map((arrows) => ({ arrows })) };
  });

  gateSolvesSamples(60, "staring-arrows-2");
});
