import { describe, it, expect } from "vitest";
import { classifyAndSolve } from "../../drivers";
import { gate } from "../../gate";
import { Loop, allLoops, edgesOf } from "../../testing/loops";
import { rng } from "../../testing/rng";
import { KINDS, Kind, YajilixCanon, yajilixModel } from "./model";
import { classifyYajilix } from "./sat";
import boards from "./fixtures.json";

const ARROWS = { "^": "up", v: "down", "<": "left", ">": "right" } as const;
const STEPS = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };

/** Rows of cells: "." empty, else a clue as printed, like "L2>" (or "L>" for Majority). */
function canon(rows: string[]): YajilixCanon {
  return {
    cells: rows.map((row) =>
      row.split(" ").map((cell) => {
        if (cell === ".") return null;
        const dir = ARROWS[cell[cell.length - 1] as keyof typeof ARROWS];
        const num = cell.slice(1, -1);
        return { kind: cell[0] as Kind, dir, ...(num ? { num: Number(num) } : {}) };
      }),
    ),
  };
}

/** What the loop does in each cell, read off its cells in order. */
function kindsOf(rows: number, cols: number, loop: Loop): Kind[][] {
  const kinds = Array.from({ length: rows }, () => new Array<Kind>(cols).fill("X"));
  loop.forEach(([r, c], i) => {
    const before = loop[(i + loop.length - 1) % loop.length];
    const after = loop[(i + 1) % loop.length];
    kinds[r][c] = before[0] === after[0] || before[1] === after[1] ? "I" : "L";
  });
  return kinds;
}

/** How many cells of each kind a clue at (r, c) sees, clue cells left out. */
function sees({ cells }: YajilixCanon, kinds: Kind[][], r: number, c: number, dir: keyof typeof STEPS): Record<Kind, number> {
  const n = { L: 0, I: 0, X: 0 };
  const [dr, dc] = STEPS[dir];
  for (let y = r + dr, x = c + dc; y >= 0 && x >= 0 && y < cells.length && x < cells[0].length; y += dr, x += dc) {
    if (!cells[y][x]) n[kinds[y][x]]++;
  }
  return n;
}

function solves(board: YajilixCanon, kinds: Kind[][]): boolean {
  return board.cells.every((row, r) =>
    row.every((clue, c) => {
      if (!clue) return true;
      if (kinds[r][c] !== "X") return false;
      const n = sees(board, kinds, r, c, clue.dir);
      if (clue.num !== undefined) return n[clue.kind] === clue.num;
      return [...KINDS].sort((a, b) => n[b] - n[a])[0] === clue.kind && KINDS.filter((k) => n[k] === n[clue.kind]).length === 1;
    }),
  );
}

describe("agrees with brute force on random small boards", () => {
  const sizes = [[3, 3], [3, 4], [4, 3], [4, 4], [4, 5], [5, 4]].map(([rows, cols]) => ({
    rows,
    cols,
    loops: allLoops(rows, cols).map((loop) => ({ loop, kinds: kindsOf(rows, cols, loop) })),
  }));

  for (const majority of [false, true]) {
    it(`matches the exhaustive verdict on 1500 ${majority ? "Majority Yajilix" : "Yajilix"} boards`, () => {
      const rand = rng(majority ? 4747 : 4646);
      const pick = (n: number) => Math.floor(rand() * n);
      const seen = { none: 0, unique: 0, multiple: 0, unknown: 0 };
      for (let i = 0; i < 1500; i++) {
        const { rows, cols, loops } = sizes[pick(sizes.length)];
        // Clues off one loop, on some of the cells it leaves out.
        const { kinds } = loops[pick(loops.length)];
        const board: YajilixCanon = { cells: kinds.map((row) => row.map(() => null)) };
        const share = [0.4, 0.7, 1][pick(3)];
        kinds.forEach((row, r) =>
          row.forEach((k, c) => {
            const dir = (["up", "down", "left", "right"] as const)[pick(4)];
            if (k === "X" && rand() < share) board.cells[r][c] = { kind: KINDS[pick(3)], dir };
          }),
        );
        board.cells.forEach((row, r) =>
          row.forEach((clue, c) => {
            if (!clue) return;
            const top = (dir: typeof clue.dir) => {
              const n = sees(board, kinds, r, c, dir);
              const [a, b] = [...KINDS].sort((j, k) => n[k] - n[j]);
              return n[a] > n[b] ? a : null;
            };
            if (majority) {
              // Along an arrow with a kind alone on top, if there is one.
              clue.dir = (["up", "down", "left", "right"] as const).find((d) => top(d) && rand() < 0.5) ?? clue.dir;
              clue.kind = top(clue.dir) ?? clue.kind;
            } else clue.num = sees(board, kinds, r, c, clue.dir)[clue.kind];
            // Sometimes a misread one.
            if (rand() < 0.05) {
              clue.kind = KINDS[pick(3)];
              if (!majority) clue.num = pick(4);
            }
          }),
        );
        const answers = loops.filter((x) => solves(board, x.kinds));
        const want = answers.length === 0 ? "none" : answers.length === 1 ? "unique" : "multiple";
        const { verdict, solution } = classifyYajilix(board);
        expect({ board, verdict }).toEqual({ board, verdict: want });
        if (want === "unique") expect(solution).toEqual(edgesOf(rows, cols, answers[0].loop));
        if (rows * cols <= 12) expect(classifyAndSolve(yajilixModel(board)).verdict).toBe(want);
        seen[verdict]++;
      }
      for (const n of [seen.none, seen.unique, seen.multiple]) expect(n).toBeGreaterThan(100);
    }, 60_000);
  }
});

describe("gate()", () => {
  const digits = (rows: string[]) => rows.map((row) => [...row].map(Number));
  for (const [name, { type, cells, h, v }] of Object.entries(boards)) {
    it(`finds the hand-checked answer of ${name}`, () => {
      expect(gate(type, canon(cells))).toEqual({
        verdict: "unique",
        solution: { edges: { h: digits(h), v: digits(v) } },
      });
    }, 30_000);
  }

  it("a clue that sees no cell holds only as a count of 0", () => {
    expect(gate(46, canon([". . L0>", ". . ."]))!.verdict).toBe("unique");
    expect(gate(46, canon([". . L1>", ". . ."]))!.verdict).toBe("none");
    expect(gate(47, canon([". . L>", ". . ."]))!.verdict).toBe("none");
  });

  it("is 'unknown' when the budget runs out", () => {
    const { cells } = boards["yajilix 1"];
    expect(gate(46, canon(cells), { deadline: Date.now() - 1 })).toEqual({ verdict: "unknown", solution: null });
  });
});
