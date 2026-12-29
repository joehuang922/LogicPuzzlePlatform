import { describe, it, expect } from "vitest";
import { classifyAndSolve } from "../../drivers";
import { gate } from "../../gate";
import { Loop, allLoops, edgesOf } from "../../testing/loops";
import { rng } from "../../testing/rng";
import { randomRooms, wallsOf } from "../../testing/rooms";
import { countryRoadModel } from "./model";
import { classifyCountryRoad } from "./sat";
import boards from "./fixtures.json";

/** Does the loop pass once through every room, with no two unused cells across a wall? */
function roomsFit(room: number[][], loop: Loop): boolean {
  const ids = loop.map(([r, c]) => room[r][c]);
  const all = new Set(room.flat());
  if (new Set(ids).size !== all.size) return false;
  // Once through each room: as many changes of room round the loop as there are rooms.
  const changes = ids.filter((id, i) => id !== ids[(i + 1) % ids.length]).length;
  if (all.size > 1 && changes !== all.size) return false;
  const used = new Set(loop.map(([r, c]) => `${r},${c}`));
  const clash = (r: number, c: number, y: number, x: number) =>
    room[y]?.[x] !== undefined && room[y][x] !== room[r][c] && !used.has(`${r},${c}`) && !used.has(`${y},${x}`);
  return !room.some((row, r) => row.some((_, c) => clash(r, c, r + 1, c) || clash(r, c, r, c + 1)));
}

describe("agrees with brute force on random small boards", () => {
  for (const [rows, cols] of [[3, 3], [3, 4], [4, 4], [4, 5], [5, 4]]) {
    it(`matches the exhaustive verdict on ${rows}x${cols} boards`, () => {
      const rand = rng(4100 + rows * 10 + cols);
      const pick = (n: number) => Math.floor(rand() * n);
      const all = allLoops(rows, cols);
      const seen = { none: 0, unique: 0, multiple: 0, unknown: 0 };
      for (let i = 0; i < 300; i++) {
        // Mostly rooms that some loop fits.
        let room = randomRooms(rows, cols, rand, 0.35);
        let fitting = all.filter((loop) => roomsFit(room, loop));
        for (let tries = 0; tries < 40 && fitting.length === 0; tries++) {
          room = randomRooms(rows, cols, rand, 0.35);
          fitting = all.filter((loop) => roomsFit(room, loop));
        }
        const count = (loop: Loop, id: number) => loop.filter(([r, c]) => room[r][c] === id).length;
        // Numbers off one loop, now and then a misread one.
        const from = fitting.length > 0 ? fitting[pick(fitting.length)] : all[pick(all.length)];
        const cells = room.map((row) => row.map(() => 0));
        const numbers: [number, number][] = [];
        const share = [0.3, 0.7, 1][pick(3)];
        for (const id of new Set(room.flat())) {
          if (rand() >= share) continue;
          const n = Math.max(1, count(from, id) + (rand() < 0.12 ? pick(3) - 1 : 0));
          const places = room.flatMap((row, r) => row.flatMap((x, c) => (x === id ? [[r, c]] : [])));
          const [r, c] = places[pick(places.length)];
          cells[r][c] = n;
          numbers.push([id, n]);
        }
        const canon = { cells, grids: wallsOf(room) };
        const answers = fitting.filter((loop) => numbers.every(([id, n]) => count(loop, id) === n));
        const verdict = answers.length === 0 ? "none" : answers.length === 1 ? "unique" : "multiple";
        const want = { verdict, solution: verdict === "unique" ? edgesOf(rows, cols, answers[0]) : null };
        expect({ canon, ...classifyCountryRoad(canon) }).toEqual({ canon, ...want });
        if (rows * cols <= 12) expect(classifyAndSolve(countryRoadModel(canon)).verdict).toBe(verdict);
        seen[verdict]++;
      }
      for (const n of [seen.none, seen.unique, seen.multiple]) expect(n, JSON.stringify(seen)).toBeGreaterThan(20);
    }, 60_000);
  }
});

describe("gate()", () => {
  boards.forEach(({ canon, edges }, i) => {
    it(`finds the hand-checked answer of printed board ${i + 1}`, () => {
      expect(gate(41, canon)).toEqual({ verdict: "unique", solution: { edges } });
    }, 30_000);
  });

  it("is 'none' for a number bigger than its room", () => {
    const { canon } = boards[0];
    const cells = canon.cells.map((row) => [...row]);
    cells[0][0] = 50;
    expect(gate(41, { ...canon, cells })!.verdict).toBe("none");
  });

  it("is 'unknown' when the budget runs out", () => {
    expect(gate(41, boards[0].canon, { deadline: Date.now() - 1 })).toEqual({ verdict: "unknown", solution: null });
  });
});
