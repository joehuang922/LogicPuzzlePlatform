import { describe, it, expect } from "vitest";
import { classifyAndSolve } from "../../drivers";
import { gate } from "../../gate";
import { rng } from "../../testing/rng";
import { LRingModel, LRingSolution } from "./model";
import { classifyLRing } from "./sat";
import boards from "./fixtures.json";

/** A loop as its cells [row, col] in order. */
type Loop = [number, number][];

/** Every loop on a rows x cols grid, once each: walks from its first cell that come back. */
function allLoops(rows: number, cols: number): Loop[] {
  const out: Loop[] = [];
  const walk = (path: Loop, used: Set<number>) => {
    const [r, c] = path[path.length - 1];
    for (const [y, x] of [[r, c + 1], [r + 1, c], [r, c - 1], [r - 1, c]]) {
      if (y < 0 || x < 0 || y >= rows || x >= cols) continue;
      const id = y * cols + x;
      const first = path[0][0] * cols + path[0][1];
      // Set off to the right and come back from below, so each loop is found one way round.
      if (id === first && path.length > 3) out.push([...path]);
      if (id <= first || used.has(id) || (path.length === 1 && y !== r)) continue;
      walk([...path, [y, x]], new Set([...used, id]));
    }
  };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) walk([[r, c]], new Set([r * cols + c]));
  return out;
}

/** The turns of a loop: "r,c" -> its two arms, as [arrow code of the direction, length]. */
function turnsOf(loop: Loop): Map<string, [number, number][]> {
  const n = loop.length;
  const code = ([r, c]: number[], [y, x]: number[]) => (y < r ? 1 : x > c ? 2 : y > r ? 3 : 4);
  /** Walk from i one way round until the direction changes. */
  const arm = (i: number, way: number): [number, number] => {
    const at = (k: number) => loop[(((i + way * k) % n) + n) % n];
    const d = code(at(0), at(1));
    let length = 1;
    while (code(at(length), at(length + 1)) === d) length++;
    return [d, length];
  };
  const turns = new Map<string, [number, number][]>();
  loop.forEach((p, i) => {
    const arms = [arm(i, 1), arm(i, -1)];
    if ((arms[0][0] - arms[1][0]) % 2 !== 0) turns.set(String(p), arms);
  });
  return turns;
}

/** The arrow a turn could hold: the longer arm's direction when it is one longer, else 0. */
function arrowAt([[d, m], [e, n]]: [number, number][]): number {
  return m === n + 1 ? d : n === m + 1 ? e : 0;
}

function solves(cells: number[][], arrows: Map<string, number>, perfect: boolean): boolean {
  // `arrows`: each turn of the loop -> the arrow it could hold.
  return (
    cells.every((row, r) => row.every((v, c) => v === 0 || arrows.get(`${r},${c}`) === v)) &&
    (!perfect || [...arrows].every(([at, v]) => v === cells[Number(at.split(",")[0])][Number(at.split(",")[1])]))
  );
}

function edgesOf(rows: number, cols: number, loop: Loop): LRingSolution {
  const h = Array.from({ length: rows }, () => new Array<number>(cols - 1).fill(0));
  const v = Array.from({ length: rows - 1 }, () => new Array<number>(cols).fill(0));
  loop.forEach(([r, c], i) => {
    const [y, x] = loop[(i + 1) % loop.length];
    (r === y ? h : v)[Math.min(r, y)][Math.min(c, x)] = 1;
  });
  return { edges: { h, v } };
}

const SIZES = [[3, 3], [3, 4], [4, 3], [4, 4], [4, 5], [5, 4]].map(([rows, cols]) => ({
  rows,
  cols,
  loops: allLoops(rows, cols).map((loop) => ({
    loop,
    arrows: new Map([...turnsOf(loop)].map(([at, arms]) => [at, arrowAt(arms)])),
  })),
}));

describe("agrees with brute force on random small boards", () => {
  it("knows every loop", () => {
    // The number of simple cycles in the grid graph.
    expect(SIZES.map((s) => s.loops.length)).toEqual([13, 40, 40, 213, 1049, 1049]);
  });

  for (const perfect of [false, true]) {
    it(`matches the exhaustive verdict on 1500 ${perfect ? "Perfect L-Ring" : "L-Ring"} boards`, () => {
      const rand = rng(perfect ? 4242 : 3333);
      const pick = (n: number) => Math.floor(rand() * n);
      const seen = { none: 0, unique: 0, multiple: 0, unknown: 0 };
      for (let i = 0; i < 1500; i++) {
        const { rows, cols, loops } = SIZES[pick(SIZES.length)];
        const cells = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
        // Arrows off one loop, all of them or some.
        const keep = [1, 0.8, 0.5][pick(3)];
        for (const [at, v] of loops[pick(loops.length)].arrows) {
          const [r, c] = at.split(",").map(Number);
          if (rand() < keep) cells[r][c] = v;
        }
        // Sometimes a misread one.
        if (rand() < 0.25) cells[pick(rows)][pick(cols)] = 1 + pick(4);
        const answers = loops.filter(({ arrows }) => solves(cells, arrows, perfect));
        const want = answers.length === 0 ? "none" : answers.length === 1 ? "unique" : "multiple";
        const { verdict, solution } = classifyLRing({ cells }, perfect);
        expect({ cells, verdict }).toEqual({ cells, verdict: want });
        if (want === "unique") expect(solution).toEqual(edgesOf(rows, cols, answers[0].loop));
        if (rows * cols <= 12) expect(classifyAndSolve(LRingModel.fromCanon({ cells }, perfect)).verdict).toBe(want);
        seen[verdict]++;
      }
      for (const n of [seen.none, seen.unique, seen.multiple]) expect(n).toBeGreaterThan(100);
    }, 60_000);
  }
});

describe("sample boards (docs)", () => {
  for (const [name, { type, cells }] of Object.entries(boards)) {
    it(`proves '${name}' unique`, () => {
      expect(gate(type, { cells })!.verdict).toBe("unique");
    }, 30_000);
  }

  it("the Perfect L-Ring samples need its extra rule", () => {
    for (const { type, cells } of Object.values(boards)) {
      if (type === 42) expect(gate(33, { cells })!.verdict).toBe("multiple");
    }
  }, 30_000);
});

describe("gate()", () => {
  it("returns the LRingAnswer shape for the rule sheet's example", () => {
    const cells = [[3, 0, 4, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 1]];
    expect(gate(33, { cells })).toEqual({
      verdict: "unique",
      solution: {
        edges: {
          h: [[1, 1, 0], [0, 0, 1], [0, 1, 0], [1, 0, 1]],
          v: [[1, 0, 1, 0], [1, 0, 0, 1], [1, 1, 1, 1]],
        },
      },
    });
  });

  it("solves Perfect L-Ring's example as printed", () => {
    const cells = [[2, 0, 0, 0, 0], [0, 0, 3, 0, 0], [0, 0, 0, 0, 0], [1, 0, 0, 0, 0], [0, 0, 0, 0, 0]];
    expect(gate(42, { cells })).toEqual({
      verdict: "unique",
      solution: {
        edges: {
          h: [[1, 1, 1, 1], [0, 0, 1, 0], [0, 0, 0, 0], [1, 1, 0, 0], [0, 0, 0, 1]],
          v: [[1, 0, 0, 0, 1], [1, 0, 1, 1, 1], [1, 0, 1, 1, 1], [0, 0, 0, 1, 1]],
        },
      },
    });
  });

  it("none when an arrow points off the board", () => {
    expect(gate(33, { cells: [[1, 0, 0], [0, 0, 0], [0, 0, 0]] })!.verdict).toBe("none");
  });

  it("is 'unknown' when the budget runs out", () => {
    const { cells } = boards["l-ring-board-1"];
    expect(gate(33, { cells }, { deadline: Date.now() - 1 })).toEqual({ verdict: "unknown", solution: null });
  });
});
