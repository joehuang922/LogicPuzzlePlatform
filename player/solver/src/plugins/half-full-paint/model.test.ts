import { describe, it, expect } from "vitest";
import { classifyAndSolve } from "../../drivers";
import { gate } from "../../gate";
import { rng } from "../../testing/rng";
import { randomRooms, wallsOf } from "../../testing/rooms";
import { HalfFullPaintCanon, HalfFullPaintModel } from "./model";
import { classifyHalfFullPaint } from "./sat";
import boards from "./fixtures.json";

/** Every shading of a grid, 1 = shaded. */
function shadings(rows: number, cols: number): number[][][] {
  return Array.from({ length: 2 ** (rows * cols) }, (_, bits) =>
    Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (bits >> (r * cols + c)) & 1)),
  );
}

/** Is every room all, none or half shaded, with each colour in one piece? */
function roomsFit(room: number[][], states: number[][]): boolean {
  const parts = new Map<number, [number, number][][]>();
  room.forEach((row, r) =>
    row.forEach((id, c) => {
      if (!parts.has(id)) parts.set(id, [[], []]);
      parts.get(id)![states[r][c]].push([r, c]);
    }),
  );
  return [...parts.values()].every(([off, on]) => {
    if (off.length > 0 && on.length > 0 && off.length !== on.length) return false;
    return [off, on].every((cells) => {
      let reached = cells.slice(0, 1);
      for (let i = 0; i < cells.length; i++) {
        reached = cells.filter(([r, c]) => reached.some(([y, x]) => Math.abs(r - y) + Math.abs(c - x) <= 1));
      }
      return reached.length === cells.length;
    });
  });
}

/** The colour of a circle at doubled (dr, dc): 0 white, 1 black, 2 gray. */
function colorAt(states: number[][], dr: number, dc: number): number {
  let [on, off] = [0, 0];
  states.forEach((row, r) =>
    row.forEach((s, c) => {
      if (Math.abs(2 * r + 1 - dr) > 1 || Math.abs(2 * c + 1 - dc) > 1) return;
      if (s) on++;
      else off++;
    }),
  );
  return on === off ? 2 : on > off ? 1 : 0;
}

describe("agrees with brute force on random small boards", () => {
  for (const [rows, cols] of [[3, 3], [3, 4], [4, 3], [2, 6], [2, 4]]) {
    it(`matches the exhaustive verdict on ${rows}x${cols} boards`, () => {
      const rand = rng(4800 + rows * 10 + cols);
      const pick = (n: number) => Math.floor(rand() * n);
      const all = shadings(rows, cols);
      const seen = { none: 0, unique: 0, multiple: 0, unknown: 0 };
      for (let layout = 0; layout < 30; layout++) {
        const room = randomRooms(rows, cols, rand);
        const fitting = all.filter((states) => roomsFit(room, states));
        for (let i = 0; i < 10; i++) {
          // Circles off one answer, now and then a misread one.
          const from = fitting[pick(fitting.length)];
          const share = [0.15, 0.3, 0.6][pick(3)];
          const circles: HalfFullPaintCanon["circles"] = [];
          for (let dr = 1; dr < 2 * rows; dr++) {
            for (let dc = 1; dc < 2 * cols; dc++) {
              if ((dr % 2 === 1 && dc % 2 === 1) || rand() >= share) continue;
              circles.push({ dr, dc, color: rand() < 0.06 ? pick(3) : colorAt(from, dr, dc) });
            }
          }
          const canon = { width: cols, height: rows, grids: wallsOf(room), circles };
          const answers = fitting.filter((s) => circles.every(({ dr, dc, color }) => colorAt(s, dr, dc) === color));
          const verdict = answers.length === 0 ? "none" : answers.length === 1 ? "unique" : "multiple";
          const want = { verdict, solution: verdict === "unique" ? { states: answers[0] } : null };
          expect({ canon, ...classifyHalfFullPaint(canon) }).toEqual({ canon, ...want });
          expect(classifyAndSolve(HalfFullPaintModel.fromCanon(canon)).verdict).toBe(verdict);
          seen[verdict]++;
        }
      }
      for (const n of [seen.none, seen.unique, seen.multiple]) expect(n).toBeGreaterThan(20);
    }, 60_000);
  }
});

describe("gate()", () => {
  for (const [name, { canon, states }] of Object.entries(boards)) {
    it(`finds the hand-checked answer of printed board ${name}`, () => {
      expect(gate(48, canon)).toEqual({ verdict: "unique", solution: { states } });
    }, 30_000);
  }

  it("is 'none' for a circle at a cell's centre or outside the grid", () => {
    const { canon } = boards.example;
    for (const [dr, dc] of [[1, 1], [8, 1], [2, 0]]) {
      expect(gate(48, { ...canon, circles: [{ dr, dc, color: 0 }] })!.verdict).toBe("none");
    }
  });

  it("is 'unknown' when the budget runs out", () => {
    expect(gate(48, boards[3].canon, { deadline: Date.now() - 1 })).toEqual({ verdict: "unknown", solution: null });
  });
});
