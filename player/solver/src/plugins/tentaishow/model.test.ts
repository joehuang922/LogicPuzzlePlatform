import { describe, it, expect } from "vitest";
import { classify, countSolutions, solve } from "../../drivers";
import { gate } from "../../gate";
import { TentaishowModel, TentaishowCanon, TentaishowSolution } from "./model";
import boards from "./fixtures.json";

/** height x width canon with `[dr, dc]` dots. */
function canon(height: number, width: number, dots: number[][]): TentaishowCanon {
  return { width, height, dots: dots.map(([dr, dc]) => ({ dr, dc, color: 0 })) };
}

const model = (c: TentaishowCanon) => TentaishowModel.fromCanon(c);

/** The cells, as a bit mask, that a dot touches. */
function dotCells(width: number, dr: number, dc: number): number {
  let bits = 0;
  for (const r of new Set([(dr - 1) >> 1, dr >> 1])) for (const c of new Set([(dc - 1) >> 1, dc >> 1])) bits |= 1 << (r * width + c);
  return bits;
}

/**
 * Ground truth, built from the other end: every way to cut a small board into galaxies.
 * Lists each connected, symmetric set of cells holding its own centre, then tiles the board
 * with them. A galaxy fixes its dot (the middle of its bounding box), so the answers to a
 * puzzle are exactly the tilings whose dots are the puzzle's.
 */
function tilingsByDots(height: number, width: number): Map<string, number[][]> {
  const n = height * width;
  const near = Array.from({ length: n }, (_, x) => {
    const c = x % width;
    return (x >= width ? 1 << (x - width) : 0) | (x + width < n ? 1 << (x + width) : 0) | (c > 0 ? 1 << (x - 1) : 0) | (c < width - 1 ? 1 << (x + 1) : 0);
  });
  // Lowest cell -> the galaxies starting there.
  const galaxies: { bits: number; dot: [number, number] }[][] = Array.from({ length: n }, () => []);
  for (let bits = 1; bits < 1 << n; bits++) {
    let [top, bottom, left, right, first] = [height, -1, width, -1, -1];
    for (let x = 0; x < n; x++) {
      if (!((bits >> x) & 1)) continue;
      if (first < 0) first = x;
      top = Math.min(top, Math.floor(x / width));
      bottom = Math.floor(x / width);
      left = Math.min(left, x % width);
      right = Math.max(right, x % width);
    }
    const dot: [number, number] = [top + bottom + 1, left + right + 1];
    const own = dotCells(width, ...dot);
    if ((bits & own) !== own) continue;
    let symmetric = true;
    for (let x = 0; x < n && symmetric; x++) {
      if ((bits >> x) & 1) symmetric = ((bits >> ((top + bottom - Math.floor(x / width)) * width + left + right - (x % width))) & 1) === 1;
    }
    if (!symmetric) continue;
    let reached = 1 << first;
    for (let before = 0; before !== reached; ) {
      before = reached;
      for (let x = 0; x < n; x++) if ((reached >> x) & 1) reached |= near[x] & bits;
    }
    if (reached === bits) galaxies[first].push({ bits, dot });
  }

  const out = new Map<string, number[][]>();
  const region = new Array<number>(n).fill(-1);
  const dots: string[] = [];
  const tile = (used: number) => {
    let x = 0;
    while (x < n && (used >> x) & 1) x++;
    if (x === n) {
      const key = [...dots].sort().join(" ");
      if (!out.has(key)) out.set(key, []);
      out.get(key)!.push([...region]);
      return;
    }
    for (const { bits, dot } of galaxies[x]) {
      if (bits & used) continue;
      for (let y = x; y < n; y++) if ((bits >> y) & 1) region[y] = x;
      dots.push(dot.join());
      tile(used | bits);
      dots.pop();
    }
  };
  tile(0);
  return out;
}

/** The walls between the regions of a cell -> region map. */
function walls(height: number, width: number, region: number[]): TentaishowSolution {
  const wall = (x: number, y: number) => (region[x] === region[y] ? 0 : 1);
  return {
    edges: {
      h: Array.from({ length: height - 1 }, (_, r) => Array.from({ length: width }, (_, c) => wall(r * width + c, (r + 1) * width + c))),
      v: Array.from({ length: height }, (_, r) => Array.from({ length: width - 1 }, (_, c) => wall(r * width + c, r * width + c + 1))),
    },
  };
}

describe("small boards", () => {
  it("one dot in the middle takes the whole board", () => {
    expect(solve(model(canon(2, 3, [[2, 3]])))).toEqual({ edges: { h: [[0, 0, 0]], v: [[0, 0], [0, 0]] } });
  });

  it("no answer when a cell is out of every dot's reach", () => {
    expect(classify(model(canon(1, 3, [[1, 1]])))).toBe("none");
  });

  it("no answer when two dots touch the same cell or one hangs off the board", () => {
    expect(classify(model(canon(1, 3, [[1, 2], [1, 3]])))).toBe("none");
    expect(classify(model(canon(1, 2, [[1, 4]])))).toBe("none");
  });
});

describe("agrees with every tiling of small boards", () => {
  // mulberry32
  let seed = 2020;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = (n: number) => Math.floor(rand() * n);

  for (const [height, width] of [[3, 3], [3, 4], [4, 4], [3, 5]]) {
    it(`${height}x${width}: every solvable set of dots, and as many random ones`, () => {
      const answers = tilingsByDots(height, width);
      const seen = [0, 0, 0];
      const check = (key: string) => {
        const dots = key.split(" ").map((d) => d.split(",").map(Number));
        const expected = answers.get(key) ?? [];
        const c = canon(height, width, dots);
        const got = countSolutions(model(c), 1000);
        if (got !== expected.length) expect({ key, got }).toEqual({ key, got: expected.length });
        seen[Math.min(expected.length, 2)]++;
        if (expected.length === 1) expect(solve(model(c))).toEqual(walls(height, width, expected[0]));
      };
      const keys = [...answers.keys()];
      for (const key of keys) check(key);
      // Solvable sets with one dot nudged: near misses, mostly without an answer.
      for (const key of keys) {
        const dots = key.split(" ");
        const i = pick(dots.length);
        const [dr, dc] = dots[i].split(",").map(Number);
        dots[i] = [Math.min(2 * height - 1, Math.max(1, dr + pick(3) - 1)), Math.min(2 * width - 1, Math.max(1, dc + pick(3) - 1))].join();
        if (new Set(dots).size === dots.length) check(dots.sort().join(" "));
      }
      for (const count of seen) expect(count).toBeGreaterThan(0);
    }, 60_000);
  }
});

describe("sample boards (docs/tentaishow)", () => {
  for (const [name, b] of Object.entries(boards)) {
    it(`proves the ${b.height}x${b.width} '${name}' board unique without search`, () => {
      const c = canon(b.height, b.width, b.dots);
      expect(model(c).isSolved()).toBe(true);
      expect(classify(model(c))).toBe("unique");
    });
  }
});

describe("gate()", () => {
  it("returns the TentaishowAnswer shape for a unique puzzle", () => {
    expect(gate(20, canon(2, 3, [[2, 1], [2, 4]]))).toEqual({
      verdict: "unique",
      solution: { edges: { h: [[0, 0, 0]], v: [[1, 0], [1, 0]] } },
    });
  });

  it("is 'unknown' when the budget runs out while probing", () => {
    // Ambiguous, so something is left to probe.
    const [key] = [...tilingsByDots(4, 4)].find(([, t]) => t.length > 1)!;
    const c = canon(4, 4, key.split(" ").map((d) => d.split(",").map(Number)));
    expect(gate(20, c)).toEqual({ verdict: "multiple", solution: null });
    expect(gate(20, c, { deadline: Date.now() - 1 })).toEqual({ verdict: "unknown", solution: null });
  });
});
