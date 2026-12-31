import { describe, expect, it } from "vitest";
import { fromAnswer, validateSukoro } from "../../../../frontend/src/components/sukoroRules";
import { gate } from "../../gate";
import { agreesWithBruteForce, allGrids, cellsOf, onePiece } from "../../testing/bruteForce";
import { gateSolvesSamples, samples } from "../../testing/samples";
import { classifySukoro } from "./sat";

/**
 * Every finished board of a size, by its own rule check: which cells hold a number settles
 * the numbers, so go through those and keep the ones where the counts obey the rules.
 */
function finished(rows: number, cols: number): number[][][] {
  return allGrids(rows, cols)
    .filter((g) => g.flat().includes(1) && onePiece(cellsOf(g, (v) => v === 1)))
    .map((g) =>
      g.map((row, r) =>
        row.map((v, c) => v * ((g[r - 1]?.[c] ?? 0) + (g[r + 1]?.[c] ?? 0) + (row[c - 1] ?? 0) + (row[c + 1] ?? 0))),
      ),
    )
    .filter((g) => g.every((row, r) => row.every((v, c) => v === 0 || (v !== row[c + 1] && v !== g[r + 1]?.[c]))))
    // A lone cell counts no neighbours, and 0 is not a number to write.
    .filter((g) => g.flat().some((v) => v > 0));
}

describe("Sukoro", () => {
  const sizes = [[3, 3], [3, 4], [4, 4], [2, 6], [1, 5]].map(([rows, cols]) => finished(rows, cols));

  agreesWithBruteForce("random boards", { boards: 3000, seed: 74, least: 200 }, classifySukoro, ({ rand, pick }) => {
    const all = sizes[pick(sizes.length)];
    // Givens off one answer; now and then a misread one, or one where nothing belongs.
    const share = [0.15, 0.3, 0.5][pick(3)];
    const cells = all[pick(all.length)].map((row) =>
      row.map((n) => (rand() < 0.03 ? 1 + pick(4) : n > 0 && rand() < share ? n : 0)),
    );
    const answers = all.filter((g) => cells.every((row, r) => row.every((n, c) => n === 0 || n === g[r][c])));
    return { canon: { cells }, answers: answers.map((numbers) => ({ numbers })) };
  });

  gateSolvesSamples(74, "sukoro");

  it("gives answers the web board accepts, and 'none' for a given with too few neighbours", () => {
    for (const { canon } of samples("sukoro")) {
      const answer = gate(74, canon)!.solution as { numbers: number[][] };
      expect(validateSukoro(canon, fromAnswer(canon, answer))).toBe(true);
    }
    expect(gate(74, { cells: [[3, 0], [0, 0]] })!.verdict).toBe("none");
  });
});
