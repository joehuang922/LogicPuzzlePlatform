import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { classify, solve } from "../../drivers";
import { gate } from "../../gate";
import { ShakashakaCanon, ShakashakaModel } from "./model";

const FIXTURES: { id: string; cells: number[][] }[] = JSON.parse(
  readFileSync(fileURLToPath(new URL("./fixtures.json", import.meta.url)), "utf8")
);
const doc = (name: string): ShakashakaCanon =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../../../../docs/shakashaka/${name}`, import.meta.url)), "utf8"));

// -- An independent geometric check, sharing nothing with the model's vertex table. ----
// Each cell splits into four quarter triangles by its diagonals: N, E, S, W (each with
// the centre and one cell edge). A triangle covers the two quarters on the edges at its
// right-angle corner (◤ = N + W, ◥ = N + E, ◣ = S + W, ◢ = S + E).
const N = 0, E = 1, S = 2, W = 3;
const COVER: Record<number, number[]> = { 0: [], 1: [N, W], 2: [N, E], 3: [S, W], 4: [S, E] };

/** Every white region (white quarters joined across shared sides) is a rectangle. */
function rectanglesOnly(cells: number[][], states: number[][]): boolean {
  const rows = cells.length;
  const cols = cells[0].length;
  const id = (r: number, c: number, q: number) => (r * cols + c) * 4 + q;
  const white = new Uint8Array(rows * cols * 4);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (cells[r][c] !== -1) continue;
      for (let q = 0; q < 4; q++) if (!COVER[states[r][c]].includes(q)) white[id(r, c, q)] = 1;
    }
  }
  // Quarter corners: the centre and the two ends of its cell edge.
  const corners = (r: number, c: number, q: number): [number, number][] => {
    const ends = [[[c, r], [c + 1, r]], [[c + 1, r], [c + 1, r + 1]], [[c, r + 1], [c + 1, r + 1]], [[c, r], [c, r + 1]]][q];
    return [[c + 0.5, r + 0.5], ...(ends as [number, number][])];
  };
  const neighbours = (r: number, c: number, q: number): number[] => {
    const out = [id(r, c, (q + 1) % 4), id(r, c, (q + 3) % 4)];
    const [dr, dc, opp] = [[-1, 0, S], [0, 1, W], [1, 0, N], [0, -1, E]][q];
    const rr = r + dr;
    const cc = c + dc;
    if (rr >= 0 && cc >= 0 && rr < rows && cc < cols) out.push(id(rr, cc, opp));
    return out;
  };
  const seen = new Uint8Array(white.length);
  for (let start = 0; start < white.length; start++) {
    if (!white[start] || seen[start]) continue;
    let count = 0;
    let [x0, x1, y0, y1, u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const k = stack.pop()!;
      count++;
      const q = k % 4;
      const cell = (k - q) / 4;
      const r = Math.floor(cell / cols);
      const c = cell % cols;
      for (const [x, y] of corners(r, c, q)) {
        [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
        [u0, u1, v0, v1] = [Math.min(u0, x + y), Math.max(u1, x + y), Math.min(v0, x - y), Math.max(v1, x - y)];
      }
      for (const n of neighbours(r, c, q)) {
        if (white[n] && !seen[n]) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    const area = count / 4;
    const axis = (x1 - x0) * (y1 - y0);
    const diamond = ((u1 - u0) * (v1 - v0)) / 2;
    if (Math.abs(area - axis) > 1e-9 && Math.abs(area - diamond) > 1e-9) return false;
  }
  return true;
}

function cluesHold(cells: number[][], states: number[][]): boolean {
  for (let r = 0; r < cells.length; r++) {
    for (let c = 0; c < cells[0].length; c++) {
      const n = cells[r][c];
      if (n < 0 || n > 4) continue;
      let t = 0;
      for (const [rr, cc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) if (states[rr]?.[cc] > 0) t++;
      if (t !== n) return false;
    }
  }
  return true;
}

/** Every filling of a layout's white cells whose regions are all rectangles. */
function rectangleFillings(cells: number[][]): number[][][] {
  const whites: [number, number][] = [];
  cells.forEach((row, r) => row.forEach((v, c) => v === -1 && whites.push([r, c])));
  const out: number[][][] = [];
  const states = cells.map((row) => row.map(() => 0));
  const total = 5 ** whites.length;
  for (let code = 0; code < total; code++) {
    let k = code;
    for (const [r, c] of whites) {
      states[r][c] = k % 5;
      k = Math.floor(k / 5);
    }
    if (rectanglesOnly(cells, states)) out.push(states.map((row) => row.slice()));
  }
  return out;
}

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("shakashaka geometry check (test helper)", () => {
  it("accepts a diamond and squares, rejects a lone triangle and an L", () => {
    // ◤◥ over ◣◢ leaves a white diamond; ◢◣ over ◥◤ a black one with four white
    // corner triangles.
    expect(rectanglesOnly([[-1, -1], [-1, -1]], [[1, 2], [3, 4]])).toBe(true);
    expect(rectanglesOnly([[-1, -1], [-1, -1]], [[4, 3], [2, 1]])).toBe(false);
    expect(rectanglesOnly([[-1, -1], [-1, -1]], [[0, 0], [0, 0]])).toBe(true);
    expect(rectanglesOnly([[-1, -1], [-1, -1]], [[1, 0], [0, 0]])).toBe(false);
    expect(rectanglesOnly([[-1, -1], [-1, 5]], [[0, 0], [0, 0]])).toBe(false);
  });
});

describe("shakashaka gate", () => {
  it("proves every production board and doc sample unique, with a valid solution", () => {
    const boards = [
      ...FIXTURES,
      ...["board-shakashaka", "board-shakashaka-medium", "board-shakashaka-titled"].map((n) => ({ id: n, ...doc(`${n}.canon.json`) })),
    ];
    for (const { id, cells } of boards) {
      const result = gate(11, { cells })!;
      expect(result.verdict, id).toBe("unique");
      const { states } = result.solution as { states: number[][] };
      expect(rectanglesOnly(cells, states), id).toBe(true);
      expect(cluesHold(cells, states), id).toBe(true);
    }
  });

  it("agrees with brute force on random small boards", () => {
    const rand = rng(11);
    const tally = { none: 0, unique: 0, multiple: 0 };
    for (let layout = 0; layout < 150; layout++) {
      const rows = 2 + Math.floor(rand() * 3);
      const cols = 2 + Math.floor(rand() * 3);
      const cells = Array.from({ length: rows }, () => Array.from({ length: cols }, () => (rand() < 0.2 ? 5 : -1)));
      if (cells.flat().filter((v) => v === -1).length > 7) continue;
      const fillings = rectangleFillings(cells);
      for (let variant = 0; variant < 6; variant++) {
        // Numbers read off one filling (or none), some nudged off by one.
        const pick = fillings.length > 0 && rand() < 0.9 ? fillings[Math.floor(rand() * fillings.length)] : null;
        const clued = cells.map((row, r) =>
          row.map((v, c) => {
            if (v !== 5 || !pick || rand() < 0.6) return v;
            let t = 0;
            for (const [rr, cc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) if (pick[rr]?.[cc] > 0) t++;
            return rand() < 0.1 ? Math.min(4, t + 1) : t;
          })
        );
        const matches = fillings.filter((f) => cluesHold(clued, f)).length;
        const expected = (["none", "unique", "multiple"] as const)[Math.min(matches, 2)];
        const model = ShakashakaModel.fromCanon({ cells: clued });
        expect(classify(model), JSON.stringify(clued)).toBe(expected);
        if (expected === "unique") {
          const { states } = solve(model)!;
          expect(rectanglesOnly(clued, states) && cluesHold(clued, states)).toBe(true);
        }
        tally[expected]++;
      }
    }
    expect(tally.none).toBeGreaterThan(10);
    expect(tally.unique).toBeGreaterThan(10);
    expect(tally.multiple).toBeGreaterThan(10);
  }, 120_000);

  it("a contradiction found while building stays dead", () => {
    // A 4 with only two white neighbours.
    expect(ShakashakaModel.fromCanon({ cells: [[4, -1], [-1, 5]] }).isDead()).toBe(true);
  });
});
