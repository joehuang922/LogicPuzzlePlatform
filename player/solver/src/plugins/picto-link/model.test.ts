import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { classify, solve } from "../../drivers";
import { gate } from "../../gate";
import { PictoLinkCanon, PictoLinkModel, PictoLinkSolution } from "./model";

/** Production boards (distinct canons of type 27 at the time of writing). */
const FIXTURES: { id: string; cells: number[][] }[] = JSON.parse(
  readFileSync(fileURLToPath(new URL("./fixtures.json", import.meta.url)), "utf8")
);

/**
 * Check a solution against the rules from scratch: every `1` clue is a single, every
 * other clue ends exactly one path of its value's length, paths join equal clues, pass
 * through no other clue, and never branch or touch each other.
 */
function assertValid(canon: PictoLinkCanon, sol: PictoLinkSolution) {
  const rows = canon.cells.length;
  const cols = canon.cells[0].length;
  const deg = Array.from({ length: rows }, () => new Array(cols).fill(0));
  const adj = new Map<string, [number, number][]>();
  const link = (a: [number, number], b: [number, number]) => {
    for (const [p, q] of [[a, b], [b, a]] as const) {
      deg[p[0]][p[1]]++;
      adj.set(`${p}`, [...(adj.get(`${p}`) ?? []), q]);
    }
  };
  sol.edges.h.forEach((row, r) => row.forEach((on, c) => on && link([r, c], [r, c + 1])));
  sol.edges.v.forEach((row, r) => row.forEach((on, c) => on && link([r, c], [r + 1, c])));
  const singles = new Set(sol.singles.map((s) => `${s}`));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const n = canon.cells[r][c];
      expect(deg[r][c]).toBeLessThanOrEqual(n >= 2 ? 1 : n === 1 ? 0 : 2);
      expect(singles.has(`${[r, c]}`)).toBe(n === 1);
      if (n < 2) continue;
      expect(deg[r][c]).toBe(1);
      // Walk to the other end.
      let prev = `${[r, c]}`;
      let cur = adj.get(prev)![0];
      let len = 2;
      while (canon.cells[cur[0]][cur[1]] === 0) {
        expect(deg[cur[0]][cur[1]]).toBe(2);
        const next = adj.get(`${cur}`)!.find((q) => `${q}` !== prev)!;
        prev = `${cur}`;
        cur = next;
        len++;
      }
      expect(canon.cells[cur[0]][cur[1]]).toBe(n);
      expect(len).toBe(n);
    }
  }
}

/**
 * Independent brute force: link the first open clue (n >= 2) to some open clue of the
 * same value by every simple path of n cells over free empty cells, recursively; count
 * solutions up to `cap`. Shares nothing with the model.
 */
function bruteCount(cells: number[][], cap = 2): number {
  const rows = cells.length;
  const cols = cells[0].length;
  const used = cells.map((row) => row.map(() => false));
  const clues: [number, number][] = [];
  cells.forEach((row, r) => row.forEach((v, c) => v >= 2 && clues.push([r, c])));
  const rec = (): number => {
    const first = clues.find(([r, c]) => !used[r][c]);
    if (!first) return 1;
    const n = cells[first[0]][first[1]];
    let found = 0;
    const walk = (r: number, c: number, len: number) => {
      if (found >= cap) return;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rr = r + dr;
        const cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= rows || cc >= cols || used[rr][cc]) continue;
        const v = cells[rr][cc];
        if (v !== 0) {
          if (v === n && len + 1 === n) {
            used[rr][cc] = true;
            found += rec();
            used[rr][cc] = false;
          }
          continue;
        }
        if (len + 1 >= n) continue;
        used[rr][cc] = true;
        walk(rr, cc, len + 1);
        used[rr][cc] = false;
      }
    };
    used[first[0]][first[1]] = true;
    walk(first[0], first[1], 1);
    used[first[0]][first[1]] = false;
    return Math.min(found, cap);
  };
  return rec();
}

/** A seeded PRNG (mulberry32), so failures reproduce. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random board: random walks laid on an empty grid, their ends clued with their length. */
function randomBoard(rand: () => number, rows: number, cols: number): number[][] {
  const cells = Array.from({ length: rows }, () => new Array(cols).fill(0));
  const taken = cells.map((row) => row.map(() => false));
  for (let tries = 0; tries < rows * cols; tries++) {
    const r0 = Math.floor(rand() * rows);
    const c0 = Math.floor(rand() * cols);
    if (taken[r0][c0]) continue;
    const want = 1 + Math.floor(rand() * 6);
    const path: [number, number][] = [[r0, c0]];
    taken[r0][c0] = true;
    while (path.length < want) {
      const [r, c] = path[path.length - 1];
      const opts = [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]].filter(
        ([rr, cc]) => rr >= 0 && cc >= 0 && rr < rows && cc < cols && !taken[rr][cc]
      );
      if (opts.length === 0) break;
      const [rr, cc] = opts[Math.floor(rand() * opts.length)];
      taken[rr][cc] = true;
      path.push([rr, cc]);
    }
    const n = path.length;
    const [a, b] = [path[0], path[n - 1]];
    cells[a[0]][a[1]] = n;
    cells[b[0]][b[1]] = n;
  }
  return cells;
}

describe("picto link gate", () => {
  it("proves every production board unique, with a valid solution", () => {
    for (const { id, cells } of FIXTURES) {
      const result = gate(27, { cells })!;
      expect(result.verdict, id).toBe("unique");
      assertValid({ cells }, result.solution as PictoLinkSolution);
    }
  });

  it("solves the doc example", () => {
    const cells = [
      [2, 0, 0, 0, 1],
      [2, 0, 0, 0, 0],
      [0, 4, 0, 0, 4],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
    ];
    const sol = solve(PictoLinkModel.fromCanon({ cells }))!;
    assertValid({ cells }, sol);
    expect(sol.singles).toEqual([[0, 4]]);
  });

  it("an unpartnered clue or an odd value count has no solution", () => {
    expect(classify(PictoLinkModel.fromCanon({ cells: [[3, 0, 0, 0]] }))).toBe("none");
    // Dead at construction stays dead (probing must not revive it).
    expect(PictoLinkModel.fromCanon({ cells: [[3, 0, 0, 0]] }).isDead()).toBe(true);
    expect(classify(PictoLinkModel.fromCanon({ cells: [[2, 2, 2]] }))).toBe("none");
    expect(classify(PictoLinkModel.fromCanon({ cells: [[1, 0], [0, 1]] }))).toBe("unique");
  });

  it("two routes for one pair is ambiguous", () => {
    // The 3s sit diagonally: through (0,1) or through (1,0).
    expect(classify(PictoLinkModel.fromCanon({ cells: [[3, 0], [0, 3]] }))).toBe("multiple");
  });

  it("reports unknown when the paths are too many to enumerate", () => {
    const cells = Array.from({ length: 20 }, () => new Array(20).fill(0));
    cells[0][0] = 39;
    cells[19][19] = 39;
    cells[0][1] = 39;
    cells[1][0] = 39;
    expect(gate(27, { cells })!.verdict).toBe("unknown");
  });

  it("agrees with brute force on random small boards", () => {
    const rand = rng(27);
    const tally = { none: 0, unique: 0, multiple: 0 };
    for (let i = 0; i < 300; i++) {
      const rows = 3 + Math.floor(rand() * 4);
      const cols = 3 + Math.floor(rand() * 4);
      const cells = randomBoard(rand, rows, cols);
      // Drop a random clue now and then, for boards with no solution.
      if (rand() < 0.2) {
        const r = Math.floor(rand() * rows);
        const c = Math.floor(rand() * cols);
        if (cells[r][c] >= 2) cells[r][c] = 0;
      }
      const expected = ["none", "unique", "multiple"][bruteCount(cells)] as keyof typeof tally;
      const model = PictoLinkModel.fromCanon({ cells });
      expect(classify(model), JSON.stringify(cells)).toBe(expected);
      if (expected === "unique") assertValid({ cells }, solve(model)!);
      tally[expected]++;
    }
    // The generator covers every verdict.
    expect(tally.none).toBeGreaterThan(10);
    expect(tally.unique).toBeGreaterThan(10);
    expect(tally.multiple).toBeGreaterThan(10);
  });
});
