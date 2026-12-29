import { describe } from "vitest";
import { validateMelonPie } from "../../../../frontend/src/components/melonPieRules";
import { agreesWithBruteForce } from "../../testing/bruteForce";
import { gateSolvesSamples } from "../../testing/samples";
import { segmentsOf, toEdges } from "../loop/segments";
import { classifyMelonPie } from "./sat";

/** The sets of segments with no point where three meet, by the points where one ends. */
function drawings(rows: number, cols: number) {
  const board = segmentsOf(rows, cols);
  const byEnds = new Map<string, number[]>();
  for (let set = 1; set < 1 << board.segments.length; set++) {
    const touching = new Array<number>(rows * cols).fill(0);
    board.segments.forEach(([a, b], s) => {
      if (!(set & (1 << s))) return;
      touching[a]++;
      touching[b]++;
    });
    const ends = touching.flatMap((n, x) => (n === 1 ? [x] : []));
    if (touching.includes(3) || ends.length === 0) continue;
    byEnds.set(ends.join(), [...(byEnds.get(ends.join()) ?? []), set]);
  }
  return { rows, cols, byEnds: [...byEnds], edges: (set: number) => toEdges(board, (s) => (set & (1 << s)) !== 0) };
}

describe("Melon Pie", () => {
  const sizes = [drawings(3, 3), drawings(3, 4)];

  agreesWithBruteForce("random boards", { boards: 2000, seed: 49 }, classifyMelonPie, ({ pick }) => {
    const { rows, cols, byEnds, edges } = sizes[pick(2)];
    const [ends, sets] = byEnds[pick(byEnds.length)];
    const colors = 1 + pick(3);
    const circles = ends.split(",").map((x) => ({ r: Math.floor(Number(x) / cols), c: Number(x) % cols, color: pick(colors) }));
    const canon = { width: cols - 1, height: rows - 1, circles };
    return { canon, answers: sets.map(edges).filter((answer) => validateMelonPie(canon as never, answer.edges)) };
  });

  gateSolvesSamples(49, "melon-pie");
});
