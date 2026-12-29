import { describe } from "vitest";
import { validateDotPlate } from "../../../../frontend/src/components/dotPlateRules";
import { agreesWithBruteForce } from "../../testing/bruteForce";
import { gateSolvesSamples } from "../../testing/samples";
import { classifyDotPlate } from "./sat";

/** Every division of a grid into blocks of the right shapes. */
function plates(rows: number, cols: number) {
  const dots = Array.from({ length: rows + 1 }, () => new Array<number>(cols + 1).fill(0));
  const none = { h: dots.slice(2).map(() => new Array<number>(cols).fill(0)), v: dots.slice(1).map(() => new Array<number>(cols - 1).fill(0)) };
  const all: (typeof none)[] = [];
  const count = (rows - 1) * cols;
  for (let set = 0; set < 1 << (count + rows * (cols - 1)); set++) {
    const h = none.h.map((row, r) => row.map((_, c) => (set >> (r * cols + c)) & 1));
    const v = none.v.map((row, r) => row.map((_, c) => (set >> (count + r * (cols - 1) + c)) & 1));
    // A point with one line is a loose end.
    const loose = h.some((row, r) => row.slice(1).some((q, c) => row[c] + q + v[r][c] + v[r + 1][c] < 2));
    if (!loose && validateDotPlate({ dots, grids: none }, { h, v })) all.push({ h, v });
  }
  return { rows, cols, all };
}

describe("Dot Plate", () => {
  const sizes = [plates(3, 3), plates(3, 4), plates(2, 5)];

  agreesWithBruteForce("random boards", { boards: 1500, seed: 59 }, classifyDotPlate, ({ rand, pick }) => {
    const { rows, cols, all } = sizes[pick(3)];
    const { h, v } = all[pick(all.length)];
    const share = [0.1, 0.3, 0.6][pick(3)];
    const some = (row: number[]) => row.map((q) => (rand() < 0.1 ? q : 0));
    // Dots where three lines meet, now and then elsewhere; never on a corner.
    const dots = Array.from({ length: rows + 1 }, (_, r) =>
      Array.from({ length: cols + 1 }, (_, c) => {
        const [edgeR, edgeC] = [r % rows === 0, c % cols === 0];
        if (edgeR && edgeC) return 0;
        if (rand() < 0.01) return 1;
        const across = edgeR ? 2 : (h[r - 1][c - 1] ?? 0) + (h[r - 1][c] ?? 0);
        const down = edgeC ? 2 : (v[r - 1]?.[c - 1] ?? 0) + (v[r]?.[c - 1] ?? 0);
        return Number(across + down === 3 && rand() < share);
      }),
    );
    const canon = { dots, grids: { h: h.map(some), v: v.map(some) } };
    return { canon, answers: all.filter((lines) => validateDotPlate(canon, lines)).map((grids) => ({ grids })) };
  });

  gateSolvesSamples(59, "dot-plate");
});
