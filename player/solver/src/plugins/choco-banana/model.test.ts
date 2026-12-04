import { describe, it, expect } from "vitest";
import { classify, countSolutions, solve } from "../../drivers";
import { gate } from "../../gate";
import { ChocoBananaModel, ChocoBananaCanon } from "./model";
import boards from "./fixtures.json";

const model = (c: ChocoBananaCanon) => ChocoBananaModel.fromCanon(c);

/**
 * Independent rule check: every shaded group fills its bounding box, no white group does,
 * and every clue equals the size of its group.
 */
function isValidSolution(c: ChocoBananaCanon, states: number[][]): boolean {
  const rows = c.cells.length;
  const cols = c.cells[0].length;
  const seen = states.map((row) => row.map(() => false));
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      if (seen[r][k]) continue;
      const colour = states[r][k];
      const cells: [number, number][] = [];
      const stack: [number, number][] = [[r, k]];
      seen[r][k] = true;
      while (stack.length) {
        const [y, x] = stack.pop()!;
        cells.push([y, x]);
        for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ny = y + dy;
          const nx = x + dx;
          if (ny < 0 || nx < 0 || ny >= rows || nx >= cols || seen[ny][nx] || states[ny][nx] !== colour) continue;
          seen[ny][nx] = true;
          stack.push([ny, nx]);
        }
      }
      const ys = cells.map(([y]) => y);
      const xs = cells.map(([, x]) => x);
      const box = (Math.max(...ys) - Math.min(...ys) + 1) * (Math.max(...xs) - Math.min(...xs) + 1);
      if ((box === cells.length) !== (colour === 1)) return false;
      if (cells.some(([y, x]) => c.cells[y][x] > 0 && c.cells[y][x] !== cells.length)) return false;
    }
  }
  return true;
}

/** Ground truth: every shading of the board, counted up to 2. */
function bruteForce(c: ChocoBananaCanon): number {
  const rows = c.cells.length;
  const cols = c.cells[0].length;
  let found = 0;
  for (let mask = 0; mask < 1 << (rows * cols) && found < 2; mask++) {
    const states = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, k) => (mask >> (r * cols + k)) & 1));
    if (isValidSolution(c, states)) found++;
  }
  return found;
}

describe("small boards", () => {
  it("a 2x2 of 4s is one shaded square", () => {
    const c = { cells: [[4, 4], [4, 4]] };
    expect(bruteForce(c)).toBe(1);
    expect(solve(model(c))).toEqual([[1, 1], [1, 1]]);
  });

  it("a white 1 or 2 is impossible, so a lone 1 is shaded", () => {
    const c = { cells: [[1, 0], [0, 0]] };
    // The other three cells form a white L (not a rectangle).
    expect(bruteForce(c)).toBe(1);
    expect(solve(model(c))).toEqual([[1, 0], [0, 0]]);
  });

  it("a 2x2 of 3s has no answer (a 3-cell shaded group is a line, a white one an L)", () => {
    const c = { cells: [[3, 3], [3, 3]] };
    expect(bruteForce(c)).toBe(0);
    expect(classify(model(c))).toBe("none");
  });

  it("an empty 2x2 is ambiguous", () => {
    expect(countSolutions(model({ cells: [[0, 0], [0, 0]] }), 2)).toBe(2);
  });
});

describe("agrees with brute force on random small boards", () => {
  let seed = 20261204;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000;

  /** A random shading's group sizes, so the clued board has at least one answer. */
  function cluesFromShading(rows: number, cols: number, density: number): number[][] {
    const states = Array.from({ length: rows }, () => Array.from({ length: cols }, () => (rand() < 0.5 ? 1 : 0)));
    const size = states.map((row) => row.map(() => 0));
    const seen = states.map((row) => row.map(() => false));
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        if (seen[r][k]) continue;
        const cells: [number, number][] = [];
        const stack: [number, number][] = [[r, k]];
        seen[r][k] = true;
        while (stack.length) {
          const [y, x] = stack.pop()!;
          cells.push([y, x]);
          for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const ny = y + dy;
            const nx = x + dx;
            if (ny < 0 || nx < 0 || ny >= rows || nx >= cols || seen[ny][nx] || states[ny][nx] !== states[r][k]) continue;
            seen[ny][nx] = true;
            stack.push([ny, nx]);
          }
        }
        for (const [y, x] of cells) size[y][x] = cells.length;
      }
    }
    return size.map((row) => row.map((n) => (rand() < density ? n : 0)));
  }

  it("matches the exhaustive count on 600 boards", () => {
    const verdicts = { 0: 0, 1: 0, 2: 0 };
    for (let i = 0; i < 600; i++) {
      // At most 16 cells (65536 shadings each), so the exhaustive count stays quick.
      const rows = 2 + Math.floor(rand() * 3);
      const cols = 2 + Math.floor(rand() * (rows === 2 ? 7 : rows === 3 ? 3 : 3));
      const cells = cluesFromShading(rows, cols, 0.2 + rand() * 0.7);
      // Now and then a random clue, which usually leaves no answer.
      if (rand() < 0.25) cells[Math.floor(rand() * rows)][Math.floor(rand() * cols)] = 1 + Math.floor(rand() * 6);
      const c = { cells };
      const expected = bruteForce(c);
      const got = countSolutions(model(c), 2);
      expect({ c, got }).toEqual({ c, got: expected });
      verdicts[expected as 0 | 1 | 2]++;
      if (expected === 1) expect(isValidSolution(c, solve(model(c))!)).toBe(true);
    }
    expect(verdicts[0]).toBeGreaterThan(0);
    expect(verdicts[1]).toBeGreaterThan(0);
    expect(verdicts[2]).toBeGreaterThan(0);
  }, 120_000);
});

describe("sample boards", () => {
  // Production boards (by id prefix) and the doc samples. Two production boards have no
  // answer as stored: a clue was misread, so the gate must report "none".
  for (const [name, b] of Object.entries(boards as unknown as Record<string, ChocoBananaCanon & { expect?: string }>)) {
    const want = b.expect ?? "unique";
    it(`classifies the ${b.cells.length}x${b.cells[0].length} '${name}' board as ${want}`, () => {
      expect(classify(model(b), { deadline: Date.now() + 10_000 })).toBe(want);
      if (want === "unique") expect(isValidSolution(b, solve(model(b))!)).toBe(true);
    });
  }
});

describe("gate()", () => {
  it("returns the ChocoBananaAnswer shape for a unique puzzle", () => {
    expect(gate(16, { cells: [[4, 4], [4, 4]] })).toEqual({ verdict: "unique", solution: { states: [[1, 1], [1, 1]] } });
  });

  it("reports 'multiple' and 'none' with no solution", () => {
    expect(gate(16, { cells: [[0, 0], [0, 0]] })).toEqual({ verdict: "multiple", solution: null });
    expect(gate(16, { cells: [[3, 3], [3, 3]] })).toEqual({ verdict: "none", solution: null });
  });
});
