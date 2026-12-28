import { describe, it, expect } from "vitest";
import { classify, countSolutions, solve } from "../../drivers";
import { gate } from "../../gate";
import { HellGolfModel, HellGolfCanon, HellGolfSolution } from "./model";
import boards from "./fixtures.json";

/** Rows of '.' and '#' (lake), balls as [r, c, n], goals as [r, c]. */
function canon(lakes: string[], balls: number[][], goals: number[][]): HellGolfCanon {
  return {
    lakes: lakes.map((row) => [...row].map((x) => (x === "#" ? 1 : 0))),
    balls: balls.map(([r, c, n]) => ({ r, c, n })),
    goals,
  };
}

const model = (c: HellGolfCanon) => HellGolfModel.fromCanon(c);
const STEPS = [[0, 1], [1, 0], [0, -1], [-1, 0]];

/**
 * Independent ground truth, from the rules rather than the model: play the balls one after
 * the other on one shared grid of used cells, sliding cell by cell, and collect every way
 * that puts them all on goals.
 */
function bruteForce(c: HellGolfCanon): HellGolfSolution[] {
  const rows = c.lakes.length;
  const cols = c.lakes[0].length;
  const EMPTY = 0, USED = 1, GOAL = 2;
  const board = c.lakes.map((row) => row.map(() => EMPTY));
  for (const { r, c: k } of c.balls) board[r][k] = USED;
  for (const [r, k] of c.goals) board[r][k] = GOAL;
  const out: HellGolfSolution[] = [];
  const paths: [number, number][][] = [];
  const play = (b: number) => {
    if (b === c.balls.length) {
      out.push({ trails: paths.map((path) => ({ path: [...path] })) });
      return;
    }
    const move = (r: number, k: number, n: number) => {
      for (const [dr, dk] of n > 0 ? STEPS : []) {
        const slid: [number, number][] = [];
        let landed = false;
        for (let i = 1; i <= n; i++) {
          const y = r + dr * i;
          const x = k + dk * i;
          const here = board[y]?.[x];
          if (here === undefined || here === USED || (here === GOAL && i < n)) break;
          slid.push([y, x]);
          landed = i === n && !c.lakes[y][x];
        }
        if (!landed) continue;
        const [y, x] = slid[n - 1];
        const holed = board[y][x] === GOAL;
        for (const [a, z] of slid) board[a][z] = USED;
        paths[b].push([y, x]);
        if (holed) play(b + 1);
        else move(y, x, n - 1);
        paths[b].pop();
        for (const [a, z] of slid) board[a][z] = EMPTY;
        if (holed) board[y][x] = GOAL;
      }
    };
    const { r, c: k, n } = c.balls[b];
    paths.push([[r, k]]);
    move(r, k, n);
    paths.pop();
  };
  play(0);
  return out;
}

describe("small boards", () => {
  it("shortens each move by one and stops on the goal", () => {
    const c = canon(["...", "..."], [[0, 0, 2]], [[1, 2]]);
    expect(solve(model(c))).toEqual({ trails: [{ path: [[0, 0], [0, 2], [1, 2]] }] });
    expect(classify(model(c))).toBe("unique");
  });

  it("a ball may slide over a lake but not stop on it", () => {
    expect(classify(model(canon([".#."], [[0, 0, 2]], [[0, 2]])))).toBe("unique");
    expect(classify(model(canon(["..#", "..."], [[0, 0, 2]], [[1, 2]])))).toBe("none");
  });

  it("a ball may not slide over a goal or another ball", () => {
    expect(classify(model(canon(["...."], [[0, 0, 3]], [[0, 2]])))).toBe("none");
    expect(classify(model(canon(["....", "...."], [[0, 0, 3], [0, 1, 1]], [[0, 3], [1, 1]])))).toBe("none");
  });

  it("two balls that can swap goals make the board ambiguous", () => {
    // Each ball sits diagonal to neither goal: both goals touch both balls.
    const c = canon(["..", ".."], [[0, 0, 1], [1, 1, 1]], [[0, 1], [1, 0]]);
    expect(countSolutions(model(c), 10)).toBe(2);
  });

  it("no answer when balls and goals don't pair up", () => {
    expect(classify(model(canon(["..."], [[0, 0, 1]], [[0, 1], [0, 2]])))).toBe("none");
    expect(classify(model(canon(["..."], [], [])))).toBe("none");
  });
});

describe("agrees with brute force on random small boards", () => {
  // mulberry32: the LCG other tests use loses low bits in a double and soon repeats itself.
  let seed = 1919;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = (n: number) => Math.floor(rand() * n);

  /** Where a ball at (r, k) comes to rest after 1 to n random moves over any cell. */
  const wander = (lakes: string[], r: number, k: number, n: number): number[] => {
    for (let left = n, stop = pick(n); left > stop; left--) {
      const open = STEPS.map(([dr, dk]) => [r + dr * left, k + dk * left]).filter(([y, x]) => lakes[y]?.[x] === ".");
      if (open.length === 0) break;
      [r, k] = open[pick(open.length)];
    }
    return [r, k];
  };

  it("matches the exhaustive answers on 10000 boards", () => {
    const verdicts = [0, 0, 0];
    for (let i = 0; i < 10_000; i++) {
      const rows = 4 + pick(3);
      const cols = 4 + pick(3);
      const lakes = Array.from({ length: rows }, () => Array.from({ length: cols }, () => (rand() < 0.15 ? "#" : ".")).join(""));
      const land: number[][] = [];
      lakes.forEach((row, r) => [...row].forEach((x, k) => x === "." && land.push([r, k])));
      for (let j = land.length - 1; j > 0; j--) {
        const k = pick(j + 1);
        [land[j], land[k]] = [land[k], land[j]];
      }
      const n = 1 + pick(4);
      const balls = land.slice(0, n).map((x) => [...x, 1 + pick(4)]);
      // Goals where a random play of each ball ends, when those are free cells; otherwise
      // anywhere, which seldom has an answer.
      const ends = balls.map(([r, k, m]) => wander(lakes, r, k, m));
      const free = new Set([...balls.map(([r, k]) => `${r},${k}`), ...ends.map(String)]).size === 2 * n;
      const c = canon(lakes, balls, free ? ends : land.slice(n, 2 * n));
      const expected = bruteForce(c);
      expect({ c, got: countSolutions(model(c), 10_000) }).toEqual({ c, got: expected.length });
      verdicts[Math.min(expected.length, 2)]++;
      if (expected.length > 0) expect(expected).toContainEqual(solve(model(c)));
    }
    for (const count of verdicts) expect(count).toBeGreaterThan(20);
  }, 60_000);
});

describe("sample boards", () => {
  for (const [name, b] of Object.entries(boards)) {
    it(`proves the ${b.lakes.length}x${b.lakes[0].length} '${name}' board unique without search`, () => {
      const c = canon(b.lakes, b.balls, b.goals);
      expect(model(c).isSolved()).toBe(true);
      expect(bruteForce(c)).toEqual([solve(model(c))]);
    }, 30_000);
  }
});

describe("gate()", () => {
  it("returns the HellGolfAnswer shape for a unique puzzle", () => {
    expect(gate(19, canon(["...", "..."], [[0, 0, 2]], [[1, 2]]))).toEqual({
      verdict: "unique",
      solution: { trails: [{ path: [[0, 0], [0, 2], [1, 2]] }] },
    });
  });

  it("is 'unknown' when the budget runs out while listing trails", () => {
    const open = Array.from({ length: 60 }, () => ".".repeat(60));
    const c = canon(open, [[30, 30, 18]], [[32, 33]]);
    expect(gate(19, c, { deadline: Date.now() - 1 })).toEqual({ verdict: "unknown", solution: null });
  });
});
