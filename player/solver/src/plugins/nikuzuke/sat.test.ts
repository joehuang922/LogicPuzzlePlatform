import { describe } from "vitest";
import { validateNikuzuke } from "../../../../frontend/src/components/nikuzukeRules";
import { agreesWithBruteForce } from "../../testing/bruteForce";
import { gateSolvesSamples } from "../../testing/samples";
import { NikuzukeSolution, classifyNikuzuke } from "./sat";

/** Every way to give each cell a clue that has room for it, as borders the rules accept. */
function answersOf(cells: number[][], skeletons: number[][][]): NikuzukeSolution[] {
  const cols = cells[0].length;
  const flat = cells.flat();
  const left = flat.filter((v) => v > 0);
  const answers: NikuzukeSolution[] = [];
  const owner: number[] = [];
  let clue = 0;
  const own = flat.map((v) => (v > 0 ? clue++ : -1));
  const fill = (x: number) => {
    if (x === flat.length) {
      if (left.some((n) => n !== 0)) return;
      const differ = (a: number, b: number) => Number(owner[a] !== owner[b]);
      const h = cells.slice(1).map((row, r) => row.map((_, c) => differ(r * cols + c, (r + 1) * cols + c)));
      const v = cells.map((row, r) => row.slice(1).map((_, c) => differ(r * cols + c, r * cols + c + 1)));
      if (validateNikuzuke({ cells, skeletons } as never, { h, v })) answers.push({ grids: { h, v } });
      return;
    }
    left.forEach((n, k) => {
      if (n === 0 || (own[x] >= 0 && own[x] !== k)) return;
      left[k]--;
      owner[x] = k;
      fill(x + 1);
      left[k]++;
    });
  };
  fill(0);
  return answers;
}

describe("Nikuzuke", () => {
  agreesWithBruteForce("random boards", { boards: 1200, seed: 54 }, classifyNikuzuke, ({ rand, pick }) => {
    const [rows, cols] = [[2, 4], [3, 3], [2, 5]][pick(3)];
    const cells = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    // Sizes that add up to the board (now and then one off), each on a cell of its own.
    let rest = rows * cols;
    while (rest > 0) {
      const [r, c] = [pick(rows), pick(cols)];
      if (cells[r][c] > 0) continue;
      const n = Math.min(rest, 1 + pick(4));
      cells[r][c] = n;
      rest -= n;
    }
    if (rand() < 0.03) cells[pick(rows)][pick(cols)]++;
    const skeletons: number[][][] = [];
    const seen = new Set<string>();
    for (let n = pick(5); n > 0; n--) {
      const path = [[pick(rows), pick(cols)]];
      for (let k = 1 + pick(2); k > 0; k--) {
        const [r, c] = path[path.length - 1];
        const next = [r + pick(3) - 1, c + pick(3) - 1];
        const step = JSON.stringify([[r, c], next].sort((a, b) => a[0] - b[0] || a[1] - b[1]));
        if (cells[next[0]]?.[next[1]] === undefined || (next[0] === r && next[1] === c) || seen.has(step)) continue;
        seen.add(step);
        path.push(next);
      }
      if (path.length > 1) skeletons.push(path);
    }
    return { canon: { cells, skeletons }, answers: answersOf(cells, skeletons) };
  });

  gateSolvesSamples(54, "nikuzuke");
});
