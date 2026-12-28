import { describe, it, expect } from "vitest";
import { classifyAndSolve } from "../../drivers";
import { gate } from "../../gate";
import { rng } from "../../testing/rng";
import { MinusRoomCanon, MinusRoomModel } from "./model";
import { classifyMinusRoom } from "./sat";
import boards from "./fixtures.json";

/** Every filling of the grid with 1..max, and no 2x2 of one number. */
function fillings(rows: number, cols: number, max: number): number[][][] {
  let grids: number[][] = [[]];
  for (let x = 0; x < rows * cols; x++) {
    grids = grids.flatMap((g) => Array.from({ length: max }, (_, i) => [...g, i + 1]));
    if (x < cols || x % cols === 0) continue;
    grids = grids.filter((g) => new Set([g[x], g[x - 1], g[x - cols], g[x - cols - 1]]).size > 1);
  }
  return grids.map((g) => Array.from({ length: rows }, (_, r) => g.slice(r * cols, (r + 1) * cols)));
}

/** Room ids: some neighbouring cells joined at random. */
function randomRooms(rows: number, cols: number, rand: () => number): number[][] {
  let room = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => r * cols + c));
  const join = (a: number, b: number) => (room = room.map((row) => row.map((x) => (x === a ? b : x))));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (c + 1 < cols && rand() < 0.45) join(room[r][c], room[r][c + 1]);
      if (r + 1 < rows && rand() < 0.45) join(room[r][c], room[r + 1][c]);
    }
  }
  return room;
}

/** Each room has every number not at all, or in one joined block of that many cells. */
function blocksFit(room: number[][], grid: number[][]): boolean {
  const cells = new Map<string, [number, number][]>();
  grid.forEach((row, r) =>
    row.forEach((n, c) => {
      const key = `${room[r][c]}:${n}`;
      cells.set(key, [...(cells.get(key) ?? []), [r, c]]);
    }),
  );
  return [...cells].every(([key, all]) => {
    if (all.length !== Number(key.split(":")[1])) return false;
    let reached = [all[0]];
    for (let i = 0; i < all.length; i++) {
      reached = all.filter(([r, c]) => reached.some(([y, x]) => Math.abs(r - y) + Math.abs(c - x) <= 1));
    }
    return reached.length === all.length;
  });
}

describe("agrees with brute force on random small boards", () => {
  for (const [rows, cols, max] of [[2, 3, 3], [3, 3, 3], [2, 4, 3], [2, 4, 4], [4, 2, 3]]) {
    it(`matches the exhaustive verdict on ${rows}x${cols} boards with 1 to ${max}`, () => {
      const rand = rng(rows * 100 + cols * 10 + max);
      const pick = (n: number) => Math.floor(rand() * n);
      const all = fillings(rows, cols, max);
      const seen = { none: 0, unique: 0, multiple: 0, unknown: 0 };
      for (let layout = 0; layout < 40; layout++) {
        const room = randomRooms(rows, cols, rand);
        const wall = (a: number, b: number) => (a === b ? 0 : 1);
        const edges = {
          h: room.slice(1).map((row, r) => row.map((x, c) => wall(x, room[r][c]))),
          v: room.map((row) => row.slice(1).map((x, c) => wall(x, row[c]))),
        };
        const fitting = all.filter((g) => blocksFit(room, g));
        for (let i = 0; i < 10; i++) {
          // Clues off one answer, or off any filling when the rooms have none; now and then a misread one.
          const from = fitting.length > 0 ? fitting[pick(fitting.length)] : all[pick(all.length)];
          const share = [0, 0.15, 0.3][pick(3)];
          const cells = from.map((row) => row.map((n) => (rand() < share ? (rand() < 0.1 ? 1 + pick(max) : n) : 0)));
          const circles: MinusRoomCanon["circles"] = [];
          for (let dr = 0; dr < 2 * rows - 1; dr++) {
            for (let dc = 0; dc < 2 * cols - 1; dc++) {
              if ((dr + dc) % 2 === 0 || rand() >= share) continue;
              const value = Math.abs(from[dr >> 1][dc >> 1] - from[(dr + 1) >> 1][(dc + 1) >> 1]);
              circles.push({ dr, dc, value: rand() < 0.1 ? pick(max) : value });
            }
          }
          const canon = { rows, cols, max, cells, edges, circles };
          const answers = fitting.filter(
            (g) =>
              cells.every((row, r) => row.every((n, c) => n === 0 || n === g[r][c])) &&
              circles.every(
                ({ dr, dc, value }) => Math.abs(g[dr >> 1][dc >> 1] - g[(dr + 1) >> 1][(dc + 1) >> 1]) === value,
              ),
          );
          const verdict = answers.length === 0 ? "none" : answers.length === 1 ? "unique" : "multiple";
          const want = { verdict, solution: verdict === "unique" ? answers[0] : null };
          expect({ canon, ...classifyMinusRoom(canon) }).toEqual({ canon, ...want });
          expect(classifyAndSolve(MinusRoomModel.fromCanon(canon)).verdict).toBe(verdict);
          seen[verdict]++;
        }
      }
      for (const n of [seen.none, seen.unique, seen.multiple]) expect(n).toBeGreaterThan(20);
    }, 60_000);
  }
});

describe("gate()", () => {
  boards.forEach(({ canon, numbers }, i) => {
    it(`finds the hand-checked answer of printed board ${i + 1}`, () => {
      expect(gate(39, canon)).toEqual({ verdict: "unique", solution: { numbers } });
    }, 30_000);
  });

  it("is 'none' for a given above the largest number or a circle off the edges", () => {
    const { canon } = boards[0];
    const cells = canon.cells.map((row) => [...row]);
    cells[0][0] = 5;
    expect(gate(39, { ...canon, cells })!.verdict).toBe("none");
    expect(gate(39, { ...canon, circles: [{ dr: 1, dc: 1, value: 0 }] })!.verdict).toBe("none");
  });

  it("is 'none' for a room too big for one block of each number", () => {
    const open = { h: [[0, 0]], v: [[0], [0]] };
    expect(gate(39, { rows: 2, cols: 2, max: 2, cells: [[0, 0], [0, 0]], edges: open, circles: [] })!.verdict).toBe("none");
  });

  it("is 'unknown' when the budget runs out", () => {
    expect(gate(39, boards[2].canon, { deadline: Date.now() - 1 })).toEqual({ verdict: "unknown", solution: null });
  });
});
