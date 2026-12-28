import { describe, it, expect } from "vitest";
import { classifyAndSolve } from "../../drivers";
import { gate } from "../../gate";
import { rng } from "../../testing/rng";
import { OminoTreeCanon, OminoTreeModel, OminoTreeSolution } from "./model";
import { classifyOminoTree } from "./sat";
import boards from "./fixtures.json";

type Arrow = OminoTreeCanon["arrows"][number];

/** Arrows as "r,c dir". */
function canon(numbers: number[][], arrows: string[]): OminoTreeCanon {
  return {
    rows: numbers.length,
    cols: numbers[0].length,
    numbers,
    arrows: arrows.map((a) => {
      const [at, dir] = a.split(" ");
      const [r, c] = at.split(",").map(Number);
      return { r, c, dir: dir as Arrow["dir"] };
    }),
  };
}

/** A way to divide a grid into connected blocks. */
interface Division {
  /** The arrow each border between two blocks could hold, by its "r,c" / "r,c" cells. */
  arrows: Map<string, Arrow>;
  /** Cell -> its block's size. */
  size: number[];
  /** Cell -> its block. */
  block: number[];
}

/** Every division of a rows x cols grid: give the first free cell each block it could be in. */
function divisions(rows: number, cols: number): Division[] {
  const n = rows * cols;
  const near = (x: number) =>
    [x % cols ? x - 1 : -1, x % cols < cols - 1 ? x + 1 : -1, x - cols, x + cols].filter((y) => y >= 0 && y < n);
  const out: Division[] = [];
  const block = new Array<number>(n).fill(-1);
  const place = (id: number) => {
    const first = block.indexOf(-1);
    if (first < 0) return void out.push(describeDivision([...block]));
    // Grow a block from `first`: decide on one cell of its edge at a time.
    const grow = (refused: number[]) => {
      const next = block.findIndex((b, x) => b === -1 && !refused.includes(x) && near(x).some((y) => block[y] === id));
      if (next < 0) return place(id + 1);
      block[next] = id;
      grow(refused);
      block[next] = -1;
      grow([...refused, next]);
    };
    block[first] = id;
    grow([]);
    block[first] = -1;
  };
  const describeDivision = (of: number[]): Division => {
    const cells = (id: number) => of.flatMap((b, x) => (b === id ? [[Math.floor(x / cols), x % cols]] : []));
    const grown = (a: number, b: number) => {
      const [small, big] = [cells(a), cells(b)];
      if (big.length !== small.length + 1) return false;
      return big.some((_, skip) => {
        const rest = big.filter((_, i) => i !== skip);
        const [dr, dc] = [rest[0][0] - small[0][0], rest[0][1] - small[0][1]];
        return rest.every(([r, c], i) => r === small[i][0] + dr && c === small[i][1] + dc);
      });
    };
    const arrows = new Map<string, Arrow>();
    for (let x = 0; x < n; x++) {
      for (const y of near(x)) {
        if (of[x] === of[y] || !grown(of[x], of[y])) continue;
        const dir = y === x + 1 ? "right" : y === x - 1 ? "left" : y > x ? "down" : "up";
        arrows.set([Math.min(x, y), Math.max(x, y)].join(), { r: Math.floor(x / cols), c: x % cols, dir });
      }
    }
    return { arrows, block: of, size: of.map((b) => cells(b).length) };
  };
  place(0);
  return out;
}

const step = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };

function solves({ cols, numbers, arrows }: OminoTreeCanon, d: Division): boolean {
  if (numbers.flat().some((n, x) => n > 0 && n !== d.size[x])) return false;
  const touched = new Set<number>();
  for (const { r, c, dir } of arrows) {
    const [x, y] = [r * cols + c, (r + step[dir][0]) * cols + c + step[dir][1]];
    if (d.arrows.get([Math.min(x, y), Math.max(x, y)].join())?.dir !== dir) return false;
    touched.add(d.block[x]).add(d.block[y]);
  }
  return d.block.every((b) => touched.has(b));
}

function wallsOf(rows: number, cols: number, block: number[]): OminoTreeSolution {
  const wall = (x: number, y: number) => (block[x] === block[y] ? 0 : 1);
  return {
    grids: {
      h: Array.from({ length: rows - 1 }, (_, r) => Array.from({ length: cols }, (_, c) => wall(r * cols + c, (r + 1) * cols + c))),
      v: Array.from({ length: rows }, (_, r) => Array.from({ length: cols - 1 }, (_, c) => wall(r * cols + c, r * cols + c + 1))),
    },
  };
}

describe("agrees with brute force on random small boards", () => {
  const sizes = [[2, 3], [3, 3], [2, 5], [3, 4], [4, 3]].map(([rows, cols]) => {
    const all = divisions(rows, cols);
    // The ones some set of arrows makes an answer: every block has an arrow.
    const possible = all.filter((d) => {
      const touched = new Set([...d.arrows.keys()].flatMap((k) => k.split(",").map((x) => d.block[Number(x)])));
      return d.block.every((b) => touched.has(b));
    });
    return { rows, cols, all, possible };
  });

  it("knows every division", () => {
    // Connected partitions of the 3x3 grid graph.
    expect(sizes[1].all.length).toBe(1434);
  });

  it("matches the exhaustive verdict on 1000 boards", () => {
    const rand = rng(3838);
    const pick = (n: number) => Math.floor(rand() * n);
    const seen = { none: 0, unique: 0, multiple: 0, unknown: 0 };
    for (let i = 0; i < 1000; i++) {
      const { rows, cols, possible } = sizes[pick(sizes.length)];
      const d = possible[pick(possible.length)];
      const [keepArrow, keepNumber] = [[1, 0.8, 0.6][pick(3)], [0, 0.1, 0.4][pick(3)]];
      const arrows = [...d.arrows.values()].filter(() => rand() < keepArrow);
      const flat = d.size.map((n) => (rand() < keepNumber ? n : 0));
      // Sometimes a misread number.
      if (rand() < 0.15) flat[pick(flat.length)] = 1 + pick(5);
      const numbers = Array.from({ length: rows }, (_, r) => flat.slice(r * cols, (r + 1) * cols));
      const board = { rows, cols, numbers, arrows };
      const answers = possible.filter((x) => solves(board, x));
      const want = answers.length === 0 ? "none" : answers.length === 1 ? "unique" : "multiple";
      const { verdict, solution } = classifyOminoTree(board);
      expect({ board, verdict }).toEqual({ board, verdict: want });
      if (want === "unique") expect(solution).toEqual(wallsOf(rows, cols, answers[0].block));
      if (rows * cols === 6) expect(classifyAndSolve(OminoTreeModel.fromCanon(board)).verdict).toBe(want);
      seen[verdict]++;
    }
    for (const n of [seen.none, seen.unique, seen.multiple]) expect(n).toBeGreaterThan(50);
  }, 60_000);
});

describe("gate()", () => {
  for (const [name, { numbers, arrows, h, v }] of Object.entries(boards)) {
    it(`finds the hand-checked answer of '${name}'`, () => {
      expect(gate(38, canon(numbers, arrows))).toEqual({ verdict: "unique", solution: { grids: { h, v } } });
    }, 30_000);
  }

  it("none when a block can't have an arrow, or an arrow points into a 1", () => {
    expect(gate(38, canon([[0, 0], [0, 0]], []))!.verdict).toBe("none");
    expect(gate(38, canon([[1, 0, 0, 1]], ["0,0 right"]))!.verdict).toBe("none");
    expect(gate(38, canon([[0, 0, 1]], ["0,1 right"]))!.verdict).toBe("none");
  });

  it("is 'unknown' when the budget runs out", () => {
    const { numbers, arrows } = boards["board-omino-tree-1"];
    expect(gate(38, canon(numbers, arrows), { deadline: Date.now() - 1 })).toEqual({ verdict: "unknown", solution: null });
  });
});
