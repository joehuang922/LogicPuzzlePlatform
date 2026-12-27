import { describe, it, expect } from "vitest";
import { classify, countSolutions, solve } from "../../drivers";
import { gate } from "../../gate";
import { classifyDoubleChoco } from "./lists";
import { DoubleChocoModel, DoubleChocoCanon, DoubleChocoSolution } from "./model";
import boards from "./fixtures.json";

const model = (c: DoubleChocoCanon) => DoubleChocoModel.fromCanon(c);
const production = boards as unknown as Record<string, DoubleChocoCanon>;

/** A board from rows of "w" / "g" cells, with clues as { "r,c": n }. */
function board(rows: string[], clues: Record<string, number> = {}): DoubleChocoCanon {
  return { cells: rows.map((row, r) => [...row].map((ch, c) => [ch === "g" ? 1 : 0, clues[`${r},${c}`] ?? 0] as [number, number])) };
}

/** Normalised shape key of a set of [r, c] points under one of the 8 symmetries. */
function shapeKeys(pts: [number, number][]): Set<string> {
  const keys = new Set<string>();
  const ts: ((r: number, c: number) => [number, number])[] = [
    (r, c) => [r, c], (r, c) => [c, -r], (r, c) => [-r, -c], (r, c) => [-c, r],
    (r, c) => [r, -c], (r, c) => [-c, -r], (r, c) => [-r, c], (r, c) => [c, r],
  ];
  for (const t of ts) {
    const p = pts.map(([r, c]) => t(r, c));
    const r0 = Math.min(...p.map((q) => q[0]));
    const c0 = Math.min(...p.map((q) => q[1]));
    keys.add(p.map(([r, c]) => `${r - r0}:${c - c0}`).sort().join(" "));
  }
  return keys;
}

function connected(cells: [number, number][]): boolean {
  const set = new Set(cells.map(([r, c]) => `${r},${c}`));
  const seen = new Set([`${cells[0][0]},${cells[0][1]}`]);
  const stack = [cells[0]];
  while (stack.length) {
    const [r, c] = stack.pop()!;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${r + dr},${c + dc}`;
      if (set.has(k) && !seen.has(k)) {
        seen.add(k);
        stack.push([r + dr, c + dc]);
      }
    }
  }
  return seen.size === cells.length;
}

/** Independent room check: connected, two connected congruent halves, clues = half size. */
function validRoom(c: DoubleChocoCanon, room: [number, number][]): boolean {
  if (!connected(room)) return false;
  const white = room.filter(([r, k]) => c.cells[r][k][0] === 0);
  const grey = room.filter(([r, k]) => c.cells[r][k][0] === 1);
  if (white.length === 0 || white.length !== grey.length) return false;
  if (!connected(white) || !connected(grey)) return false;
  const g = shapeKeys(grey);
  if (![...shapeKeys(white)].some((k) => g.has(k))) return false;
  return room.every(([r, k]) => c.cells[r][k][1] === 0 || c.cells[r][k][1] === white.length);
}

/** The rooms of a solution: flood fill across edges without a border. */
function roomsOfSolution(c: DoubleChocoCanon, s: DoubleChocoSolution): [number, number][][] {
  const rows = c.cells.length;
  const cols = c.cells[0].length;
  const seen = c.cells.map((row) => row.map(() => false));
  const rooms: [number, number][][] = [];
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      if (seen[r][k]) continue;
      const room: [number, number][] = [];
      const stack: [number, number][] = [[r, k]];
      seen[r][k] = true;
      while (stack.length) {
        const [y, x] = stack.pop()!;
        room.push([y, x]);
        const open: [boolean, number, number][] = [
          [y + 1 < rows && !s.grids.h[y][x], y + 1, x],
          [y > 0 && !s.grids.h[y - 1]?.[x], y - 1, x],
          [x + 1 < cols && !s.grids.v[y][x], y, x + 1],
          [x > 0 && !s.grids.v[y][x - 1], y, x - 1],
        ];
        for (const [ok, ny, nx] of open) {
          if (ok && !seen[ny][nx]) {
            seen[ny][nx] = true;
            stack.push([ny, nx]);
          }
        }
      }
      rooms.push(room);
    }
  }
  return rooms;
}

/** Every border separates two rooms and every room is valid. */
function isValidSolution(c: DoubleChocoCanon, s: DoubleChocoSolution): boolean {
  const rooms = roomsOfSolution(c, s);
  const id = new Map<string, number>();
  rooms.forEach((room, i) => room.forEach(([r, k]) => id.set(`${r},${k}`, i)));
  for (let r = 0; r < c.cells.length; r++) {
    for (let k = 0; k < c.cells[0].length; k++) {
      if (s.grids.h[r]?.[k] && id.get(`${r},${k}`) === id.get(`${r + 1},${k}`)) return false;
      if (s.grids.v[r]?.[k] && id.get(`${r},${k}`) === id.get(`${r},${k + 1}`)) return false;
    }
  }
  return rooms.every((room) => validRoom(c, room));
}

/** Ground truth: every partition into valid rooms, counted up to 2 (boards up to ~12 cells). */
function bruteForce(c: DoubleChocoCanon): { count: number; first: number[] | null } {
  const rows = c.cells.length;
  const cols = c.cells[0].length;
  const n = rows * cols;
  const owner = new Array(n).fill(-1);
  let count = 0;
  let first: number[] | null = null;
  const rec = (rooms: number) => {
    if (count >= 2) return;
    const x = owner.indexOf(-1);
    if (x < 0) {
      if (count++ === 0) first = [...owner];
      return;
    }
    const free = [];
    for (let y = x + 1; y < n; y++) if (owner[y] === -1) free.push(y);
    for (let mask = 0; mask < 1 << free.length; mask++) {
      const cells = [x, ...free.filter((_, i) => (mask >> i) & 1)];
      if (!validRoom(c, cells.map((y) => [Math.floor(y / cols), y % cols]))) continue;
      for (const y of cells) owner[y] = rooms;
      rec(rooms + 1);
      for (const y of cells) owner[y] = -1;
      if (count >= 2) return;
    }
  };
  rec(0);
  return { count, first };
}

/** A board tiled with random valid rooms of up to `max` cells a half; each clue shown with chance `density`. Needs an even number of cells. */
function randomRooms(rows: number, cols: number, max: number, density: number, rand: () => number): DoubleChocoCanon {
  const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)];
  const inside = ([r, c]: [number, number]) => r >= 0 && c >= 0 && r < rows && c < cols;
  for (;;) {
    const cells: ([number, number] | null)[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => null));
    const open = (p: [number, number], half: [number, number][]) => inside(p) && !cells[p[0]][p[1]] && !half.some(([r, c]) => r === p[0] && c === p[1]);
    const sides = ([r, c]: [number, number]): [number, number][] => [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]];
    let stuck = false;
    for (let x = 0; x < rows * cols && !stuck; x++) {
      const start: [number, number] = [Math.floor(x / cols), x % cols];
      if (cells[start[0]][start[1]]) continue;
      let ok = false;
      for (let tries = 0; tries < 200 && !ok; tries++) {
        const size = tries > 150 ? 1 : 1 + Math.floor(rand() * max);
        const half: [number, number][] = [start];
        for (let s = 0; s < 50 && half.length < size; s++) {
          const p = pick(sides(pick(half)));
          if (open(p, half)) half.push(p);
        }
        const [mr, mc] = pick(sides(pick(half)));
        const [pr, pc] = pick(half);
        const [f, g, swap] = [rand() < 0.5 ? 1 : -1, rand() < 0.5 ? 1 : -1, rand() < 0.5];
        const mate = half.map(([r, c]): [number, number] => (swap ? [mr + f * (c - pc), mc + g * (r - pr)] : [mr + f * (r - pr), mc + g * (c - pc)]));
        if (!mate.every((p) => open(p, half))) continue;
        const white = rand() < 0.5 ? 0 : 1;
        for (const [r, c] of half) cells[r][c] = [white, rand() < density ? half.length : 0];
        for (const [r, c] of mate) cells[r][c] = [1 - white, rand() < density ? half.length : 0];
        ok = true;
      }
      stuck = !ok;
    }
    if (!stuck) return { cells: cells as [number, number][][] };
  }
}

describe("small boards", () => {
  it("a white-grey domino is one room", () => {
    const c = board(["wg"]);
    expect(bruteForce(c).count).toBe(1);
    expect(solve(model(c))).toEqual({ grids: { h: [], v: [[0]] } });
  });

  it("splits a 2x2 by its clues", () => {
    // Rows "wg" / "gw": two dominoes either way (vertical or horizontal); a clue of 1 in
    // each room doesn't decide which, but a 2 joins all four, whose halves are not connected.
    const c = board(["wg", "gw"]);
    expect(bruteForce(c).count).toBe(2);
    expect(countSolutions(model(c), 2)).toBe(2);
    expect(classify(model(board(["wg", "gw"], { "0,0": 2 })))).toBe("none");
  });

  it("a 2x2 of white over grey with a 2 is the whole board", () => {
    const c = board(["ww", "gg"], { "0,0": 2 });
    expect(bruteForce(c).count).toBe(1);
    expect(solve(model(c))).toEqual({ grids: { h: [[0, 0]], v: [[0], [0]] } });
  });

  it("an unbalanced board has no answer", () => {
    expect(classify(model(board(["wwg"])))).toBe("none");
  });
});

describe("agrees with brute force on random small boards", () => {
  let seed = 4242;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000;

  it("matches the exhaustive count on 400 boards", () => {
    const verdicts = { 0: 0, 1: 0, 2: 0 };
    for (let i = 0; i < 400; i++) {
      // At most 12 cells, so the exhaustive partition count stays quick.
      const rows = 1 + Math.floor(rand() * 3);
      const cols = 2 + Math.floor(rand() * (rows === 1 ? 7 : rows === 2 ? 5 : 3));
      const cells: [number, number][][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => [rand() < 0.5 ? 1 : 0, 0] as [number, number]));
      const c = { cells };
      // Clues from one answer (when there is one), so many boards come out unique.
      const truth = bruteForce(c);
      if (truth.first) {
        const size = new Map<number, number>();
        truth.first.forEach((room) => size.set(room, (size.get(room) ?? 0) + 1));
        const density = rand();
        for (let y = 0; y < rows * cols; y++) {
          if (rand() < density) cells[Math.floor(y / cols)][y % cols][1] = size.get(truth.first[y])! / 2;
        }
      }
      if (rand() < 0.1) cells[Math.floor(rand() * rows)][Math.floor(rand() * cols)][1] = 1 + Math.floor(rand() * 3);
      const expected = bruteForce(c).count;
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

describe("room lists (lists.ts)", () => {
  it("matches the exhaustive count on 400 random boards", () => {
    let seed = 777;
    const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000;
    const verdicts = { none: 0, unique: 0, multiple: 0 } as Record<string, number>;
    for (let i = 0; i < 400; i++) {
      const rows = 1 + Math.floor(rand() * 3);
      const cols = 2 + Math.floor(rand() * (rows === 1 ? 7 : rows === 2 ? 5 : 3));
      const cells: [number, number][][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => [rand() < 0.5 ? 1 : 0, 0] as [number, number]));
      const c = { cells };
      const truth = bruteForce(c);
      if (truth.first) {
        const size = new Map<number, number>();
        truth.first.forEach((room) => size.set(room, (size.get(room) ?? 0) + 1));
        const density = rand();
        for (let y = 0; y < rows * cols; y++) {
          if (rand() < density) cells[Math.floor(y / cols)][y % cols][1] = size.get(truth.first[y])! / 2;
        }
      }
      const expected = ["none", "unique", "multiple"][bruteForce(c).count];
      const got = classifyDoubleChoco(c);
      expect({ c, got: got.verdict }).toEqual({ c, got: expected });
      verdicts[expected]++;
      if (expected === "unique") expect(isValidSolution(c, got.solution!)).toBe(true);
    }
    expect(verdicts.none).toBeGreaterThan(0);
    expect(verdicts.unique).toBeGreaterThan(0);
    expect(verdicts.multiple).toBeGreaterThan(0);
  }, 120_000);

  it("agrees with the room-by-room search on 150 boards made from random rooms", () => {
    let seed = 99;
    const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000;
    const verdicts = { none: 0, unique: 0, multiple: 0 } as Record<string, number>;
    for (let i = 0; i < 150; i++) {
      const c = randomRooms(4 + Math.floor(rand() * 4), 4 + 2 * Math.floor(rand() * 2), 5, 0.3 + 0.7 * rand(), rand);
      if (rand() < 0.15) c.cells[0][0][1] += 1;
      const expected = classify(model(c));
      const got = classifyDoubleChoco(c);
      expect({ c, got: got.verdict }).toEqual({ c, got: expected });
      verdicts[expected]++;
      if (expected === "unique") {
        expect(isValidSolution(c, got.solution!)).toBe(true);
        expect(got.solution).toEqual(solve(model(c)));
      }
    }
    expect(verdicts.none).toBeGreaterThan(0);
    expect(verdicts.unique).toBeGreaterThan(0);
    expect(verdicts.multiple).toBeGreaterThan(0);
  }, 60_000);

  it("finds the second answer of a giant with every tenth clue removed", () => {
    const c = structuredClone(production["giant-3"]);
    let seen = 0;
    for (const cell of c.cells.flat()) if (cell[1] > 0 && ++seen % 10 === 0) cell[1] = 0;
    expect(classifyDoubleChoco(c, { deadline: Date.now() + 50_000 }).verdict).toBe("multiple");
  }, 60_000);

  it("has no answer for giant 2 with the clues as first misread (13 as 1, 1 and 12)", () => {
    const c = structuredClone(production["giant-2"]);
    c.cells[35][8][1] = 1;
    c.cells[38][11][1] = 1;
    c.cells[41][8][1] = 12;
    expect(classifyDoubleChoco(c)).toEqual({ verdict: "none", solution: null });
  }, 60_000);

  it("stops at maxNodes with the same verdict every run", () => {
    expect(classifyDoubleChoco(production["39e618ef"], { maxNodes: 10 })).toEqual({ verdict: "unknown", solution: null });
  });
});

describe("production boards", () => {
  for (const [name, b] of Object.entries(production)) {
    // The giants take 1-5 s on a laptop; the rest a few milliseconds.
    it(`proves the ${b.cells.length}x${b.cells[0].length} '${name}' board unique`, () => {
      const r = gate(4, b, { deadline: Date.now() + 50_000 })!;
      expect(r.verdict).toBe("unique");
      expect(isValidSolution(b, r.solution as DoubleChocoSolution)).toBe(true);
    }, 60_000);
  }
});

describe("deadline", () => {
  it("stops the 50x64 board close to its deadline (the API request must finish in time)", () => {
    const start = Date.now();
    expect(gate(4, production["195d2e83"], { deadline: start + 500 })!.verdict).toBe("unknown");
    expect(Date.now() - start).toBeLessThan(1_500);
  }, 20_000);
});

describe("gate()", () => {
  it("returns the answer shape for a unique puzzle", () => {
    expect(gate(4, board(["wg"]))).toEqual({ verdict: "unique", solution: { grids: { h: [], v: [[0]] } } });
  });

  it("reports 'multiple' and 'none' with no solution", () => {
    expect(gate(4, board(["wg", "gw"]))).toEqual({ verdict: "multiple", solution: null });
    expect(gate(4, board(["wwg"]))).toEqual({ verdict: "none", solution: null });
  });
});
