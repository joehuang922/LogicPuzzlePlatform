import { describe, expect, it } from "vitest";
import { validateKurodoko } from "../../../../frontend/src/components/kurodokoRules";
import { gate } from "../../gate";
import { agreesWithBruteForce, allGrids, cellsOf, onePiece } from "../../testing/bruteForce";
import { gateSolvesSamples, samples } from "../../testing/samples";
import { classifyKurodoko } from "./sat";

/** What each cell sees, by its own rule check: the unshaded runs through it across and down. */
function views(states: number[][]): number[][] {
  /** The length of the run of 0s around position i. */
  const run = (line: number[], i: number) => {
    const end = line.indexOf(1, i);
    return (end < 0 ? line.length : end) - line.lastIndexOf(1, i) - 1;
  };
  return states.map((row, r) => row.map((s, c) => (s ? 0 : run(row, c) + run(states.map((line) => line[c]), r) - 1)));
}

/** The shadings with no two shaded cells side by side and the rest in one piece. */
function shadings(rows: number, cols: number) {
  return allGrids(rows, cols)
    .filter((g) => g.every((row, r) => row.every((s, c) => !s || (!row[c + 1] && !g[r + 1]?.[c]))))
    .filter((g) => onePiece(cellsOf(g, (s) => s === 0)))
    .map((states) => ({ states, seen: views(states) }));
}

describe("Kurodoko", () => {
  const sizes = [[3, 3], [3, 4], [4, 4], [2, 6], [1, 5]].map(([rows, cols]) => shadings(rows, cols));

  agreesWithBruteForce("random boards", { boards: 3000, seed: 73, least: 200 }, classifyKurodoko, ({ rand, pick }) => {
    const all = sizes[pick(sizes.length)];
    // Clues off one answer; now and then a misread one.
    const from = all[pick(all.length)].seen;
    const share = [0.15, 0.3, 0.5][pick(3)];
    const cells = from.map((row) => row.map((n) => (n > 0 && rand() < share ? (rand() < 0.1 ? 1 + pick(8) : n) : 0)));
    const answers = all.filter(({ seen }) => cells.every((row, r) => row.every((n, c) => n === 0 || n === seen[r][c])));
    return { canon: { cells }, answers: answers.map(({ states }) => ({ states })) };
  });

  gateSolvesSamples(73, "kurodoko");

  it("gives answers the web board accepts, and 'none' for a clue that sees too much", () => {
    for (const { canon } of samples("kurodoko")) {
      expect(validateKurodoko(canon, (gate(73, canon)!.solution as { states: number[][] }).states)).toBe(true);
    }
    expect(gate(73, { cells: [[4, 0], [0, 0]] })!.verdict).toBe("none");
  });
});
