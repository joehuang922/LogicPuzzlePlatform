import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { classify } from "../../drivers";
import { gate } from "../../gate";
import { NumberLinkModel, NumberLinkSolution } from "./model";
import { classifyNumberLink } from "./sat";

/**
 * Production boards (type 17, all 45 at the time of writing) with their solution from an
 * independent CP-SAT model (directed arcs with a position counter along each path, run
 * offline): `cpSat` is its { h, v }, and every board is unique by it.
 */
const FIXTURES: { id: string; cells: number[][]; cpSat: NumberLinkSolution["edges"] }[] = JSON.parse(
  readFileSync(fileURLToPath(new URL("./fixtures.json", import.meta.url)), "utf8")
);

/** Five printed 25x25 "giants" (21-37 pairs), transcribed by hand. */
const GIANTS: { id: string; cells: number[][] }[] = JSON.parse(
  readFileSync(fileURLToPath(new URL("./giants.json", import.meta.url)), "utf8")
);

/** Every pair joined by one path, every cell on exactly one path, no loops. */
function valid(cells: number[][], { edges }: NumberLinkSolution): boolean {
  const rows = cells.length;
  const cols = cells[0].length;
  const adj = Array.from({ length: rows * cols }, () => [] as number[]);
  edges.h.forEach((row, r) => row.forEach((on, c) => on && (adj[r * cols + c].push(r * cols + c + 1), adj[r * cols + c + 1].push(r * cols + c))));
  edges.v.forEach((row, r) => row.forEach((on, c) => on && (adj[r * cols + c].push((r + 1) * cols + c), adj[(r + 1) * cols + c].push(r * cols + c))));
  const seen = new Uint8Array(rows * cols);
  for (let x = 0; x < rows * cols; x++) {
    const v = cells[Math.floor(x / cols)][x % cols];
    if (adj[x].length !== (v > 0 ? 1 : 2)) return false;
    if (v === 0 || seen[x]) continue;
    let prev = -1;
    let cur = x;
    seen[x] = 1;
    while (true) {
      const next = adj[cur].find((y) => y !== prev);
      if (next === undefined) break;
      prev = cur;
      cur = next;
      if (seen[cur]) return false;
      seen[cur] = 1;
      if (cells[Math.floor(cur / cols)][cur % cols] > 0) break;
    }
    if (cells[Math.floor(cur / cols)][cur % cols] !== v || cur === x) return false;
  }
  return seen.every(Boolean);
}

/**
 * Independent brute force: link the pairs one at a time by every simple path over free
 * cells; a full assignment counts when no cell is left over. Up to `cap` solutions.
 */
function bruteCount(cells: number[][], cap = 2): number {
  const rows = cells.length;
  const cols = cells[0].length;
  const used = cells.map((row) => row.map((v) => v > 0));
  const pairs = new Map<number, [number, number][]>();
  cells.forEach((row, r) => row.forEach((v, c) => v > 0 && pairs.set(v, [...(pairs.get(v) ?? []), [r, c]])));
  if ([...pairs.values()].some((p) => p.length !== 2)) return 0;
  const list = [...pairs.values()];
  let free = cells.flat().filter((v) => v === 0).length;
  let found = 0;
  const link = (i: number) => {
    if (found >= cap) return;
    if (i === list.length) {
      if (free === 0) found++;
      return;
    }
    const [[r0, c0], [r1, c1]] = list[i];
    const walk = (r: number, c: number) => {
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rr = r + dr;
        const cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
        if (rr === r1 && cc === c1) {
          link(i + 1);
          continue;
        }
        if (used[rr][cc]) continue;
        used[rr][cc] = true;
        free--;
        walk(rr, cc);
        free++;
        used[rr][cc] = false;
      }
    };
    walk(r0, c0);
  };
  link(0);
  return Math.min(found, cap);
}

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random board from a random cover of the grid by paths (ends numbered), or null. */
function randomBoard(rand: () => number, rows: number, cols: number): number[][] | null {
  const owner = Array.from({ length: rows }, () => new Array(cols).fill(-1));
  const paths: [number, number][][] = [];
  const free = () => owner.flat().some((o) => o < 0);
  for (let tries = 0; free() && tries < 200; tries++) {
    const empty: [number, number][] = [];
    owner.forEach((row, r) => row.forEach((o, c) => o < 0 && empty.push([r, c])));
    const start = empty[Math.floor(rand() * empty.length)];
    const path = [start];
    owner[start[0]][start[1]] = paths.length;
    const want = 2 + Math.floor(rand() * 6);
    while (path.length < want) {
      const [r, c] = path[path.length - 1];
      const opts = ([[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]] as [number, number][]).filter(
        ([rr, cc]) => rr >= 0 && cc >= 0 && rr < rows && cc < cols && owner[rr][cc] < 0
      );
      if (opts.length === 0) break;
      const next = opts[Math.floor(rand() * opts.length)];
      owner[next[0]][next[1]] = paths.length;
      path.push(next);
    }
    if (path.length === 1) {
      owner[start[0]][start[1]] = -1;
      continue;
    }
    paths.push(path);
  }
  if (free()) return null;
  const cells = Array.from({ length: rows }, () => new Array(cols).fill(0));
  paths.forEach((p, i) => {
    const [a, b] = [p[0], p[p.length - 1]];
    cells[a[0]][a[1]] = i + 1;
    cells[b[0]][b[1]] = i + 1;
  });
  return cells;
}

describe("number link gate", () => {
  it("proves every production board up to 10x10 unique, with CP-SAT's solution", () => {
    for (const { id, cells, cpSat } of FIXTURES.filter((f) => f.cells.length <= 10)) {
      const result = gate(17, { cells })!;
      expect(result.verdict, id).toBe("unique");
      const solution = result.solution as NumberLinkSolution;
      expect(valid(cells, solution), id).toBe(true);
      expect(solution.edges, id).toEqual(cpSat);
    }
  });

  // The 15x15s take seconds to minutes each (see docs/number-link): run with SLOW=1.
  it.skipIf(!process.env.SLOW)("proves the 15x15 production boards unique, with CP-SAT's solution", () => {
    for (const { id, cells, cpSat } of FIXTURES.filter((f) => f.cells.length > 10)) {
      const result = classifyNumberLink({ cells }, { deadline: Date.now() + 300_000 });
      expect(result.verdict, id).toBe("unique");
      expect(result.solution!.edges, id).toEqual(cpSat);
    }
  }, 3_600_000);

  it("reads malformed and impossible boards as having no solution", () => {
    expect(classifyNumberLink({ cells: [[1, 0, 2]] }).verdict).toBe("none"); // unpaired
    expect(classifyNumberLink({ cells: [[1, 2], [2, 1]] }).verdict).toBe("none"); // crossing
    // One path can't fill a 2x3 between the top corners; it can between opposite ones.
    expect(classifyNumberLink({ cells: [[1, 0, 1], [0, 0, 0]] }).verdict).toBe("none");
    expect(classifyNumberLink({ cells: [[1, 0, 0], [0, 0, 1]] }).verdict).toBe("unique");
    expect(NumberLinkModel.fromCanon({ cells: [[1, 2], [2, 1]] }).isDead()).toBe(true);
  });

  it("stays inside its budget on a 25x25 with 27 pairs", () => {
    // A Nikoli "giant" (2026-12): root probing alone ran ~10 s and the encoding's
    // exactly-1-of-27 colour clauses never finished, so the create request hit the API's
    // 29 s timeout (HTTP 504) instead of answering "unknown".
    const cells = [
        [5,0,0,0,0,0,0,6,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,7,0,0,0,0,0,0,8,0,0,0,0,0,0,0,0,0,0,0,0,0,9,0],
        [0,0,0,0,10,0,0,0,0,0,0,11,0,0,0,0,0,0,0,12,0,0,0,0,0],
        [0,0,0,0,0,0,13,0,0,0,0,0,0,14,0,0,0,0,0,0,0,0,9,0,0],
        [0,0,0,0,0,0,0,0,10,0,0,0,0,0,0,0,15,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,16,0,0,0],
        [0,0,0,0,6,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,17],
        [0,18,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,19,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,2,0,0,0,0,0,0,0,17,0],
        [0,0,20,0,0,0,21,0,0,0,0,0,0,3,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,4,0,0,0,0,0,0,0,0,0,0,19,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,5,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,22,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,20,0,0,0,0,0,0,0,0,0,0,4,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,3,0,0,0,0,0,0,14,0,0,0,8,0,0],
        [0,23,0,0,0,0,0,0,0,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,15,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,24,0],
        [18,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,25,0,0,0,0],
        [0,0,0,22,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,16,0,0,0,0,0,0,0,26,0,0,0,0,0,0,0,0],
        [0,0,23,0,0,0,0,0,0,0,0,7,0,0,0,0,0,0,25,0,0,0,0,0,0],
        [0,0,0,0,0,13,0,0,0,0,0,0,0,26,0,0,0,0,0,0,27,0,0,0,0],
        [0,21,0,0,0,0,0,0,0,0,0,0,0,0,0,27,0,0,0,0,0,0,11,0,0],
        [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,24,0,0,0,0,0,0,12],
    ];
    const t = Date.now();
    const verdict = gate(17, { cells }, { deadline: Date.now() + 2_000 })!.verdict;
    expect(Date.now() - t).toBeLessThan(4_000);
    expect(["unique", "unknown"]).toContain(verdict);
  });

  it("stays inside its budget on every giant, also with more than 32 pairs", () => {
    // Colour sets are words of 32 pairs. With a 32nd pair a signed AND never equalled the
    // unsigned word it was compared with, so propagation re-queued the cell for ever and
    // no deadline was looked at: the two boards with 37 pairs hung the gate.
    for (const { id, cells } of GIANTS) {
      const t = Date.now();
      const verdict = gate(17, { cells }, { deadline: Date.now() + 1_000 })!.verdict;
      expect(Date.now() - t, id).toBeLessThan(3_000);
      expect(["unique", "unknown"], id).toContain(verdict);
    }
  }, 20_000);

  // The other four stay unknown after minutes (see docs/number-link).
  it.skipIf(!process.env.SLOW)("proves a 25x25 with 37 pairs unique", () => {
    const { cells } = GIANTS[2];
    const result = classifyNumberLink({ cells }, { deadline: Date.now() + 300_000 });
    expect(result.verdict).toBe("unique");
    expect(valid(cells, result.solution!)).toBe(true);
  }, 320_000);

  it("an empty corridor is ambiguous unless the path must fill it", () => {
    // 2x3, 1s at the left corners: the path can only run round the far side.
    expect(classifyNumberLink({ cells: [[1, 0, 0], [1, 0, 0]] }).verdict).toBe("unique");
    // 3x3, 1s at opposite corners: several snakes fill it.
    expect(classifyNumberLink({ cells: [[1, 0, 0], [0, 0, 0], [0, 0, 1]] }).verdict).toBe("multiple");
  });

  it("agrees with brute force on random small boards, by SAT and by the native search", () => {
    const rand = rng(17);
    const tally = { none: 0, unique: 0, multiple: 0 };
    for (let i = 0; i < 1000; i++) {
      const rows = 3 + Math.floor(rand() * 3);
      const cols = 3 + Math.floor(rand() * 3);
      const cells = randomBoard(rand, rows, cols);
      if (!cells) continue;
      // Now and then swap two numbers, for boards with no solution.
      if (rand() < 0.35) {
        const ends = cells.flatMap((row, r) => row.map((v, c) => [r, c, v])).filter(([, , v]) => v > 0);
        const [a, b] = [ends[Math.floor(rand() * ends.length)], ends[Math.floor(rand() * ends.length)]];
        [cells[a[0]][a[1]], cells[b[0]][b[1]]] = [b[2], a[2]];
      }
      const expected = (["none", "unique", "multiple"] as const)[bruteCount(cells)];
      const bySat = classifyNumberLink({ cells });
      expect(bySat.verdict, JSON.stringify(cells)).toBe(expected);
      if (expected === "unique") expect(valid(cells, bySat.solution!)).toBe(true);
      expect(classify(NumberLinkModel.fromCanon({ cells })), JSON.stringify(cells)).toBe(expected);
      tally[expected]++;
    }
    expect(tally.none).toBeGreaterThan(40);
    expect(tally.unique).toBeGreaterThan(40);
    expect(tally.multiple).toBeGreaterThan(40);
  });
});
