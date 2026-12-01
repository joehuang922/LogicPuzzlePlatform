import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { classify, solve } from "../../drivers";
import { gate } from "../../gate";
import { TilePaintCanon, TilePaintClue, TilePaintModel } from "./model";

const doc = (name: string) =>
  JSON.parse(
    readFileSync(fileURLToPath(new URL(`../../../../../docs/tile-paint/board-tile-paint-${name}`, import.meta.url)), "utf8")
  );

/** Every clue's run holds exactly its number of shaded cells. */
function satisfies(canon: TilePaintCanon, shaded: number[][]): boolean {
  const { cells } = canon;
  for (let r = 0; r < cells.length; r++) {
    for (let c = 0; c < cells[0].length; c++) {
      const clue = cells[r][c];
      if (!clue) continue;
      if (clue.right !== null) {
        let n = 0;
        for (let cc = c + 1; cc < cells[0].length && cells[r][cc] === null; cc++) n += shaded[r][cc];
        if (n !== clue.right) return false;
      }
      if (clue.down !== null) {
        let n = 0;
        for (let rr = r + 1; rr < cells.length && cells[rr][c] === null; rr++) n += shaded[rr][c];
        if (n !== clue.down) return false;
      }
    }
  }
  return true;
}

/** Tiles by flood fill (independent of the model's union-find). */
function tilesOf(canon: TilePaintCanon): number[][][] {
  const { cells, grids } = canon;
  const rows = cells.length;
  const cols = cells[0].length;
  const seen = cells.map((row) => row.map(() => false));
  const tiles: number[][][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (cells[r][c] !== null || seen[r][c]) continue;
      const tile: number[][] = [];
      const stack = [[r, c]];
      seen[r][c] = true;
      while (stack.length) {
        const [y, x] = stack.pop()!;
        tile.push([y, x]);
        const open = [
          [y, x + 1, x + 1 < cols && !grids.v[y][x]],
          [y, x - 1, x > 0 && !grids.v[y][x - 1]],
          [y + 1, x, y + 1 < rows && !grids.h[y][x]],
          [y - 1, x, y > 0 && !grids.h[y - 1][x]],
        ] as [number, number, boolean][];
        for (const [yy, xx, ok] of open) {
          if (ok && cells[yy][xx] === null && !seen[yy][xx]) {
            seen[yy][xx] = true;
            stack.push([yy, xx]);
          }
        }
      }
      tiles.push(tile);
    }
  }
  return tiles;
}

/** Brute force over every subset of tiles; solutions counted up to 2. */
function bruteCount(canon: TilePaintCanon): number {
  const tiles = tilesOf(canon);
  let found = 0;
  for (let mask = 0; mask < 1 << tiles.length && found < 2; mask++) {
    const shaded = canon.cells.map((row) => row.map(() => 0));
    tiles.forEach((tile, i) => {
      if (mask & (1 << i)) for (const [r, c] of tile) shaded[r][c] = 1;
    });
    if (satisfies(canon, shaded)) found++;
  }
  return found;
}

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A random board as printed: a clue row and column, a few inner clue cells, random
 * walls (closed up into whole tiles), and clues read off a random shading, some blanked
 * or nudged so every verdict turns up.
 */
function randomBoard(rand: () => number): TilePaintCanon {
  const rows = 3 + Math.floor(rand() * 4);
  const cols = 3 + Math.floor(rand() * 4);
  const isClue = (r: number, c: number) => r === 0 || c === 0;
  const cells: (TilePaintClue | null)[][] = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => (isClue(r, c) || rand() < 0.06 ? { right: null, down: null } : null))
  );
  // Random walls, then closed into whole tiles: a wall inside one tile is removed.
  const grids = {
    h: Array.from({ length: rows - 1 }, () => Array.from({ length: cols }, () => (rand() < 0.45 ? 1 : 0))),
    v: Array.from({ length: rows }, () => Array.from({ length: cols - 1 }, () => (rand() < 0.45 ? 1 : 0))),
  };
  const canon: TilePaintCanon = { cells, grids };
  const tileId = new Map<string, number>();
  tilesOf(canon).forEach((tile, i) => tile.forEach((rc) => tileId.set(`${rc}`, i)));
  const same = (a: number[], b: number[]) => tileId.has(`${a}`) && tileId.get(`${a}`) === tileId.get(`${b}`);
  grids.h.forEach((row, r) => row.forEach((_, c) => same([r, c], [r + 1, c]) && (row[c] = 0)));
  grids.v.forEach((row, r) => row.forEach((_, c) => same([r, c], [r, c + 1]) && (row[c] = 0)));
  // Clues from a random shading.
  const tiles = tilesOf(canon);
  const shaded = cells.map((row) => row.map(() => 0));
  for (const tile of tiles) if (rand() < 0.5) for (const [r, c] of tile) shaded[r][c] = 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const clue = cells[r][c];
      if (!clue) continue;
      if (c + 1 < cols && cells[r][c + 1] === null && rand() < 0.65) {
        let n = 0;
        for (let cc = c + 1; cc < cols && cells[r][cc] === null; cc++) n += shaded[r][cc];
        clue.right = rand() < 0.1 ? n + 1 : n;
      }
      if (r + 1 < rows && cells[r + 1][c] === null && rand() < 0.65) {
        let n = 0;
        for (let rr = r + 1; rr < rows && cells[rr][c] === null; rr++) n += shaded[rr][c];
        clue.down = rand() < 0.1 ? n + 1 : n;
      }
    }
  }
  return canon;
}

describe("tile paint gate", () => {
  it("proves every doc sample unique, matching its CP-SAT solution", () => {
    for (const name of ["example", "small", "medium", "big"]) {
      const canon = doc(`${name}.canon.json`);
      const result = gate(40, canon)!;
      expect(result.verdict, name).toBe("unique");
      expect((result.solution as { states: number[][] }).states, name).toEqual(doc(`${name}.solution.json`).shaded);
    }
  });

  it("a tile no clue covers is ambiguous; an impossible clue has no solution", () => {
    const tile = null;
    const blank = { right: null, down: null };
    // 2x2: corner, one down clue over (1,1) only; (1,0) is a clue cell; tile (1,1).
    const flat = { h: [[1, 1]], v: [[0], [1]] };
    expect(classify(TilePaintModel.fromCanon({ cells: [[blank, { right: null, down: 1 }], [blank, tile]], grids: flat }))).toBe("unique");
    expect(classify(TilePaintModel.fromCanon({ cells: [[blank, blank], [blank, tile]], grids: flat }))).toBe("multiple");
    const impossible = TilePaintModel.fromCanon({ cells: [[blank, { right: null, down: 2 }], [blank, tile]], grids: flat });
    expect(classify(impossible)).toBe("none");
    // Dead at construction stays dead (probing must not revive it).
    expect(impossible.isDead()).toBe(true);
  });

  it("agrees with brute force on random small boards", () => {
    const rand = rng(40);
    const tally = { none: 0, unique: 0, multiple: 0 };
    for (let i = 0; i < 400; i++) {
      const canon = randomBoard(rand);
      const expected = (["none", "unique", "multiple"] as const)[bruteCount(canon)];
      const model = TilePaintModel.fromCanon(canon);
      expect(classify(model), JSON.stringify(canon)).toBe(expected);
      if (expected === "unique") expect(satisfies(canon, solve(model)!.states)).toBe(true);
      tally[expected]++;
    }
    expect(tally.none).toBeGreaterThan(20);
    expect(tally.unique).toBeGreaterThan(20);
    expect(tally.multiple).toBeGreaterThan(20);
  });
});
