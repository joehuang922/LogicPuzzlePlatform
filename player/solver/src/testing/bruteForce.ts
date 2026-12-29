import { expect, it } from "vitest";
import { Verdict } from "../drivers";
import { rng } from "./rng";

/** `rand` in [0, 1), and `pick(n)` a whole number below n. */
export interface Dice {
  rand: () => number;
  pick: (n: number) => number;
}

/**
 * A test that a classifier gives the exhaustive verdict on random boards. `make` returns a
 * board and all of its answers, in the shape the classifier gives. At least `least` boards
 * must come out each way, so that every verdict is really tried.
 */
export function agreesWithBruteForce<Canon, Solution>(
  name: string,
  { boards, seed, least = 20 }: { boards: number; seed: number; least?: number },
  classify: (canon: Canon) => { verdict: Verdict; solution: Solution | null },
  make: (dice: Dice) => { canon: Canon; answers: Solution[] },
): void {
  it(`matches the exhaustive verdict on ${boards} ${name}`, () => {
    const rand = rng(seed);
    const pick = (n: number) => Math.floor(rand() * n);
    const seen = { none: 0, unique: 0, multiple: 0 };
    for (let i = 0; i < boards; i++) {
      const { canon, answers } = make({ rand, pick });
      const verdict = answers.length === 0 ? "none" : answers.length === 1 ? "unique" : "multiple";
      const want = { verdict, solution: verdict === "unique" ? answers[0] : null };
      expect({ canon, ...classify(canon) }).toEqual({ canon, ...want });
      seen[verdict]++;
    }
    expect(Math.min(...Object.values(seen)), JSON.stringify(seen)).toBeGreaterThanOrEqual(least);
  }, 60_000);
}

/** Every grid of the values 0..states-1, small ones only. */
export function allGrids(rows: number, cols: number, states = 2): number[][][] {
  return Array.from({ length: states ** (rows * cols) }, (_, n) =>
    Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => {
        const v = n % states;
        n = Math.floor(n / states);
        return v;
      }),
    ),
  );
}

/** Are these cells [row, col] in one orthogonally (or, with `diagonal`, 8-way) joined piece? None are. */
export function onePiece(cells: number[][], diagonal = false): boolean {
  const reached = new Set(cells.slice(0, 1));
  for (const [r, c] of reached) {
    for (const cell of cells) {
      const [dr, dc] = [Math.abs(cell[0] - r), Math.abs(cell[1] - c)];
      if (dr + dc === 1 || (diagonal && dr === 1 && dc === 1)) reached.add(cell);
    }
  }
  return reached.size === cells.length;
}

/** The cells [row, col] of a grid whose value passes. */
export function cellsOf(grid: number[][], keep: (value: number, r: number, c: number) => boolean): number[][] {
  return grid.flatMap((row, r) => row.flatMap((v, c) => (keep(v, r, c) ? [[r, c]] : [])));
}
