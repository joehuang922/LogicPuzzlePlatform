import { describe, expect, it } from "vitest";
import { validateYajisanKazusan } from "../../../../frontend/src/components/yajisanKazusanRules";
import { gate } from "../../gate";
import { agreesWithBruteForce, allGrids, cellsOf, onePiece } from "../../testing/bruteForce";
import { gateSolvesSamples, samples } from "../../testing/samples";
import { YajisanKazusanCanon, classifyYajisanKazusan } from "./sat";

const DIRS = ["up", "down", "left", "right"] as const;
const sum = (line: number[]) => line.reduce((a, b) => a + b, 0);

/** The shaded cells from (r, c) in each direction, by its own rule check. */
function counts(g: number[][], r: number, c: number) {
  const column = g.map((row) => row[c]);
  return { up: sum(column.slice(0, r)), down: sum(column.slice(r + 1)), left: sum(g[r].slice(0, c)), right: sum(g[r].slice(c + 1)) };
}

/** The shadings with no two shaded cells side by side and the rest in one piece. */
function shadings(rows: number, cols: number) {
  return allGrids(rows, cols)
    .filter((g) => g.every((row, r) => row.every((s, c) => !s || (!row[c + 1] && !g[r + 1]?.[c]))))
    .filter((g) => onePiece(cellsOf(g, (s) => s === 0)))
    .map((states) => ({ states, seen: states.map((row, r) => row.map((_, c) => counts(states, r, c))) }));
}

describe("Yajisan-Kazusan", () => {
  const sizes = [[3, 3], [3, 4], [4, 4], [2, 6], [1, 5]].map(([rows, cols]) => shadings(rows, cols));

  agreesWithBruteForce("random boards", { boards: 3000, seed: 75, least: 200 }, classifyYajisanKazusan, ({ rand, pick }) => {
    const all = sizes[pick(sizes.length)];
    // Clues off one answer: true on its unshaded cells, anything on its shaded ones; now and
    // then a misread one.
    const from = all[pick(all.length)];
    const share = [0.3, 0.6, 0.9][pick(3)];
    const cells: YajisanKazusanCanon["cells"] = from.states.map((row, r) =>
      row.map((s, c) => {
        if (rand() >= share) return null;
        const dir = DIRS[pick(4)];
        return { dir, num: s === 1 || rand() < 0.1 ? pick(5) : from.seen[r][c][dir] };
      }),
    );
    const answers = all.filter(({ states, seen }) =>
      cells.every((row, r) => row.every((clue, c) => !clue || states[r][c] === 1 || seen[r][c][clue.dir] === clue.num)),
    );
    return { canon: { cells }, answers: answers.map(({ states }) => ({ states })) };
  });

  gateSolvesSamples(75, "yajisan-kazusan");

  it("gives answers the web board accepts, and shades a cell whose number is too big", () => {
    for (const { canon } of samples("yajisan-kazusan")) {
      expect(validateYajisanKazusan(canon, (gate(75, canon)!.solution as { states: number[][] }).states)).toBe(true);
    }
    const big = { dir: "right", num: 9 };
    const zero = (dir: string) => ({ dir, num: 0 });
    expect(gate(75, { cells: [[big, zero("right")]] })).toEqual({ verdict: "unique", solution: { states: [[1, 0]] } });
    expect(gate(75, { cells: [[big, big]] })!.verdict).toBe("none");
  });
});
