import { describe, it, expect } from "vitest";
import { classify, countSolutions, solve } from "../../drivers";
import { gate } from "../../gate";
import { KuralinModel, KuralinCanon, KuralinSolution } from "./model";
import boards from "./fixtures.json";

const WHITE = 0;
const BLACK = 1;
const GRAY = 2;

/** height x width canon with `[dr, dc, color]` circles. */
function canon(height: number, width: number, circles: number[][]): KuralinCanon {
  return { width, height, circles: circles.map(([dr, dc, color]) => ({ dr, dc, color })) };
}

const model = (c: KuralinCanon) => KuralinModel.fromCanon(c);

/**
 * Independent rule check, written from the rules rather than the model: a shaded cell has
 * no lines and any other cell two, the lines form one loop, and every circle compares the
 * cells whose centres are within one doubled step of it.
 */
function isValidSolution(c: KuralinCanon, { blacks, edges: { h, v } }: KuralinSolution): boolean {
  const next = (r: number, k: number): [number, number][] => {
    const out: [number, number][] = [];
    if (k > 0 && h[r][k - 1]) out.push([r, k - 1]);
    if (k < c.width - 1 && h[r][k]) out.push([r, k + 1]);
    if (r > 0 && v[r - 1][k]) out.push([r - 1, k]);
    if (r < c.height - 1 && v[r][k]) out.push([r + 1, k]);
    return out;
  };
  let onCells = 0;
  let start: [number, number] | null = null;
  for (let r = 0; r < c.height; r++) {
    for (let k = 0; k < c.width; k++) {
      if (next(r, k).length !== (blacks[r][k] ? 0 : 2)) return false;
      if (blacks[r][k]) continue;
      onCells++;
      start ??= [r, k];
    }
  }
  if (!start) return false;
  // Walk the loop; one loop iff it visits every cell with lines.
  let prev: [number, number] = [-1, -1];
  let cur = start;
  let visited = 0;
  do {
    visited++;
    const step = next(cur[0], cur[1]).find(([a, b]) => a !== prev[0] || b !== prev[1])!;
    prev = cur;
    cur = step;
  } while (cur[0] !== start[0] || cur[1] !== start[1]);
  if (visited !== onCells) return false;
  return c.circles.every(({ dr, dc, color }) => {
    let black = 0;
    let white = 0;
    for (let r = 0; r < c.height; r++) {
      for (let k = 0; k < c.width; k++) {
        if (Math.abs(2 * r + 1 - dr) > 1 || Math.abs(2 * k + 1 - dc) > 1) continue;
        if (blacks[r][k]) black++;
        else white++;
      }
    }
    return color === WHITE ? white > black : color === BLACK ? black > white : black === white;
  });
}

const loopsBySize = new Map<string, KuralinSolution[]>();

/** Every single loop on a height x width board (at most 17 edges), by trying every edge subset. */
function allLoops(height: number, width: number): KuralinSolution[] {
  const size = `${height}x${width}`;
  const known = loopsBySize.get(size);
  if (known) return known;
  const hn = height * (width - 1);
  const total = hn + (height - 1) * width;
  const incident: number[] = new Array(height * width).fill(0);
  for (let r = 0; r < height; r++) {
    for (let k = 0; k < width; k++) {
      for (const [ok, x, e] of [
        [k < width - 1, r * width + k + 1, r * (width - 1) + k],
        [r < height - 1, (r + 1) * width + k, hn + r * width + k],
      ] as [boolean, number, number][]) {
        if (!ok) continue;
        incident[r * width + k] |= 1 << e;
        incident[x] |= 1 << e;
      }
    }
  }
  const popcount = (x: number) => {
    let n = 0;
    for (; x; x &= x - 1) n++;
    return n;
  };
  const empty = canon(height, width, []);
  const out: KuralinSolution[] = [];
  for (let mask = 1; mask < 1 << total; mask++) {
    if (!incident.every((bits) => (mask & bits) === 0 || popcount(mask & bits) === 2)) continue;
    const bit = (i: number) => (mask >> i) & 1;
    const s: KuralinSolution = {
      blacks: Array.from({ length: height }, (_, r) =>
        Array.from({ length: width }, (_, k) => ((mask & incident[r * width + k]) === 0 ? 1 : 0)),
      ),
      edges: {
        h: Array.from({ length: height }, (_, r) => Array.from({ length: width - 1 }, (_, k) => bit(r * (width - 1) + k))),
        v: Array.from({ length: height - 1 }, (_, r) => Array.from({ length: width }, (_, k) => bit(hn + r * width + k))),
      },
    };
    if (isValidSolution(empty, s)) out.push(s);
  }
  loopsBySize.set(size, out);
  return out;
}

/** Ground truth: the answers among every loop the board can hold. */
const bruteForce = (c: KuralinCanon) => allLoops(c.height, c.width).filter((s) => isValidSolution(c, s));

describe("small boards", () => {
  it("a gray circle on an edge splits its two cells", () => {
    // 2x3 has three loops: the whole border, or either 2x2 half.
    expect(bruteForce(canon(2, 3, []))).toHaveLength(3);
    expect(countSolutions(model(canon(2, 3, [])), 10)).toBe(3);
    // Gray between (0,0) and (0,1): only the right half leaves one of them shaded.
    const c = canon(2, 3, [[1, 2, GRAY]]);
    expect(classify(model(c))).toBe("unique");
    expect(solve(model(c))!.blacks).toEqual([[1, 0, 0], [1, 0, 0]]);
  });

  it("a white circle takes a majority, a black one too", () => {
    expect(solve(model(canon(2, 3, [[1, 2, WHITE], [2, 5, BLACK]])))!.blacks).toEqual([[0, 0, 1], [0, 0, 1]]);
    // A corner circle: white needs 3 of its 4 cells on the loop, so the loop has to be the
    // border; black would leave too few cells for one.
    const corners = [[2, 2, WHITE], [2, 4, WHITE]];
    expect(solve(model(canon(2, 3, corners)))!.blacks).toEqual([[0, 0, 0], [0, 0, 0]]);
    expect(classify(model(canon(2, 3, [[2, 2, BLACK]])))).toBe("none");
  });

  it("a board shaded all over is no answer: there must be a loop", () => {
    expect(classify(model(canon(2, 2, [[1, 2, BLACK]])))).toBe("none");
  });

  it("a one-row board has no loop", () => {
    expect(classify(model(canon(1, 4, [[1, 2, WHITE]])))).toBe("none");
  });
});

describe("agrees with brute force on random small boards", () => {
  // mulberry32: the LCG other tests use loses low bits in a double and soon repeats itself.
  let seed = 2828;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  it("matches the exhaustive count on 1000 boards", () => {
    const verdicts = [0, 0, 0];
    for (let i = 0; i < 1000; i++) {
      // 3x3, 3x4 or 4x3: at most 17 edges.
      const height = 3 + Math.floor(rand() * 2);
      const width = height === 4 ? 3 : 3 + Math.floor(rand() * 2);
      const circles = new Map<string, number[]>();
      const n = 1 + Math.floor(rand() * 5);
      while (circles.size < n) {
        const dr = 1 + Math.floor(rand() * (2 * height - 1));
        const dc = 1 + Math.floor(rand() * (2 * width - 1));
        if (dr % 2 === 0 || dc % 2 === 0) circles.set(`${dr},${dc}`, [dr, dc, Math.floor(rand() * 3)]);
      }
      const c = canon(height, width, [...circles.values()]);
      const expected = bruteForce(c);
      expect({ c, got: countSolutions(model(c), 1000) }).toEqual({ c, got: expected.length });
      verdicts[Math.min(expected.length, 2)]++;
      if (expected.length === 1) expect(solve(model(c))).toEqual(expected[0]);
    }
    for (const count of verdicts) expect(count).toBeGreaterThan(20);
  }, 60_000);
});

describe("sample boards", () => {
  // Settled by propagation and probing at construction: a tiny node budget makes sure the
  // verdict comes from deduction, not a lucky search.
  const budget = { maxNodes: 50 };
  for (const [name, b] of Object.entries(boards)) {
    it(`proves the ${b.height}x${b.width} '${name}' board unique`, () => {
      const c = canon(b.height, b.width, b.circles);
      expect(classify(model(c), budget)).toBe("unique");
      expect(isValidSolution(c, solve(model(c), budget)!)).toBe(true);
    }, 30_000);
  }
});

describe("gate()", () => {
  it("returns the KuralinAnswer shape for a unique puzzle", () => {
    expect(gate(28, canon(2, 3, [[1, 2, GRAY]]))).toEqual({
      verdict: "unique",
      solution: {
        blacks: [[1, 0, 0], [1, 0, 0]],
        edges: { h: [[0, 1], [0, 1]], v: [[0, 1, 1]] },
      },
    });
  });

  it("reports 'multiple' and 'none' with no solution", () => {
    expect(gate(28, canon(2, 3, []))).toEqual({ verdict: "multiple", solution: null });
    expect(gate(28, canon(2, 3, [[2, 2, BLACK]]))).toEqual({ verdict: "none", solution: null });
  });
});
