import { describe } from "vitest";
import { validateHashi } from "../../../../frontend/src/components/hashiRules";
import { agreesWithBruteForce } from "../../testing/bruteForce";
import { gateSolvesSamples } from "../../testing/samples";
import { HashiSolution, classifyHashi } from "./sat";

type Span = number[][];

/** Pairs of islands in view of each other, as the points from one to the other. */
function spansOf(cells: number[][]): Span[] {
  const spans: Span[] = [];
  cells.forEach((row, r) =>
    row.forEach((v, c) => {
      for (const [dr, dc] of v > 0 ? [[0, 1], [1, 0]] : []) {
        const span = [[r, c]];
        for (let [y, x] = [r + dr, c + dc]; cells[y]?.[x] !== undefined; [y, x] = [y + dr, x + dc]) {
          span.push([y, x]);
          if (cells[y][x] > 0) {
            spans.push(span);
            break;
          }
        }
      }
    }),
  );
  return spans;
}

function build(cells: number[][], spans: Span[], counts: number[]): HashiSolution {
  const h = cells.map((row) => row.slice(1).map(() => 0));
  const v = cells.slice(1).map((row) => row.map(() => 0));
  spans.forEach((span, i) =>
    span.slice(1).forEach(([y, x], k) => ((y === span[k][0] ? h : v)[span[k][0]][span[k][1]] = counts[i])),
  );
  return { bridges: { h, v } };
}

/** The number each island would have. */
const totals = (spans: Span[], counts: number[], [r, c]: number[]) =>
  spans.reduce((sum, span, i) => {
    const end = [span[0], span[span.length - 1]].some(([y, x]) => y === r && x === c);
    return sum + (end ? counts[i] : 0);
  }, 0);

describe("Hashi", () => {
  agreesWithBruteForce("random boards", { boards: 1500, seed: 34 }, classifyHashi, ({ rand, pick }) => {
    const [rows, cols] = [3 + pick(3), 3 + pick(3)];
    const plan = Array.from({ length: rows }, () => Array.from({ length: cols }, () => Number(rand() < 0.35)));
    const spans = spansOf(plan);
    const counts = spans.map(() => pick(3));
    const cells = plan.map((row, r) =>
      row.map((v, c) => (v ? Math.max(1, totals(spans, counts, [r, c]) + (rand() < 0.02 ? 1 : 0)) : 0)),
    );
    const canon = { cells };
    const answers: HashiSolution[] = [];
    const left = cells.map((row) => [...row]);
    const islands = cells.flat().filter((v) => v > 0).length;
    const fill = (i: number, chosen: number[]) => {
      if (i === spans.length) {
        if (left.flat().some((v) => v !== 0)) return;
        const answer = build(cells, spans, chosen);
        // Bridges that cross would overwrite each other; both sides then run through one point.
        if (validateHashi(cells, answer.bridges)) answers.push(answer);
        return;
      }
      const [[r, c], [y, x]] = [spans[i][0], spans[i][spans[i].length - 1]];
      for (let n = 0; n <= Math.min(2, left[r][c], left[y][x]); n++) {
        left[r][c] -= n;
        left[y][x] -= n;
        // Rows of an island's spans come in order, so a number that is out of spans must be met.
        const open = (cell: number[]) => spans.slice(i + 1).some((s) => [s[0], s[s.length - 1]].some(([a, b]) => a === cell[0] && b === cell[1]));
        if ((left[r][c] === 0 || open([r, c])) && (left[y][x] === 0 || open([y, x]))) fill(i + 1, [...chosen, n]);
        left[r][c] += n;
        left[y][x] += n;
      }
    };
    if (islands > 0) fill(0, []);
    return { canon, answers };
  });

  gateSolvesSamples(34, "hashi");
});
