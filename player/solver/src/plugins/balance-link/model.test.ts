import { describe, it, expect } from "vitest";
import { classifyAndSolve } from "../../drivers";
import { gate } from "../../gate";
import { rng } from "../../testing/rng";
import { BalanceLinkModel, BalanceLinkSolution } from "./model";
import { classifyBalanceLink } from "./sat";
import boards from "./fixtures.json";

type Point = [number, number];

/** Every reflection that keeps to the grid, on doubled coordinates. */
function reflections(rows: number, cols: number): ((p: Point) => Point)[] {
  const out: ((p: Point) => Point)[] = [];
  for (let k = 0; k <= 4 * (rows + cols); k++) {
    out.push(([r, c]) => [r, k - c], ([r, c]) => [k - r, c], ([r, c]) => [k - c, k - r]);
    out.push(([r, c]) => [c + k, r - k], ([r, c]) => [c - k, r + k]);
  }
  return out;
}

/** Independent rule check, written from the rules rather than the model. */
function isValid(cells: number[][], { edges: { h, v } }: BalanceLinkSolution): boolean {
  const [rows, cols] = [cells.length, cells[0].length];
  const mirrors = reflections(rows, cols);
  const linked = ([r, c]: Point): Point[] => {
    const out: Point[] = [];
    if (h[r][c - 1]) out.push([r, c - 1]);
    if (h[r][c]) out.push([r, c + 1]);
    if (v[r - 1]?.[c]) out.push([r - 1, c]);
    if (v[r]?.[c]) out.push([r + 1, c]);
    return out;
  };
  const reached = new Set<string>();
  let symbols = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (cells[r][c] < 10) continue;
      symbols++;
      const line: Point[] = [[r, c]];
      for (;;) {
        const here = line[line.length - 1];
        const back = line[line.length - 2];
        const ways = linked(here);
        if (ways.length !== (line.length > 1 && cells[here[0]][here[1]] < 10 ? 2 : 1)) return false;
        if (line.length > 1 && cells[here[0]][here[1]] >= 10) break;
        line.push(ways.find((p) => String(p) !== String(back))!);
      }
      for (const p of line) {
        if (cells[p[0]][p[1]] === 1) return false;
        reached.add(String(p));
      }
      const [er, ec] = line[line.length - 1];
      if (cells[er][ec] !== cells[r][c]) return false;
      const doubled = line.map(([y, x]): Point => [2 * y, 2 * x]);
      const reversed = [...doubled].reverse().join(";");
      if (!mirrors.some((m) => doubled.map(m).join(";") === reversed)) return false;
    }
  }
  // Any other cell with a segment is on a loop or a loose end.
  const drawn = cells.flatMap((row, r) => row.flatMap((_, c) => (linked([r, c]).length ? [`${r},${c}`] : [])));
  return symbols > 0 && drawn.every((p) => reached.has(p));
}

/** Every answer: choose the segments right of and below each cell in turn, keeping to its count. */
function bruteForce(cells: number[][]): BalanceLinkSolution[] {
  const [rows, cols] = [cells.length, cells[0].length];
  const h = cells.map(() => new Array<number>(cols - 1).fill(0));
  const v = cells.slice(1).map(() => new Array<number>(cols).fill(0));
  const out: BalanceLinkSolution[] = [];
  const visit = (i: number) => {
    if (i === rows * cols) {
      const answer = { edges: { h: h.map((q) => [...q]), v: v.map((q) => [...q]) } };
      if (isValid(cells, answer)) out.push(answer);
      return;
    }
    const [r, c] = [Math.floor(i / cols), i % cols];
    const sofar = (h[r][c - 1] ?? 0) + (v[r - 1]?.[c] ?? 0);
    const allowed = cells[r][c] === 0 ? [0, 2] : cells[r][c] === 1 ? [0] : [1];
    for (const right of c < cols - 1 ? [0, 1] : [0]) {
      for (const down of r < rows - 1 ? [0, 1] : [0]) {
        if (!allowed.includes(sofar + right + down)) continue;
        if (c < cols - 1) h[r][c] = right;
        if (r < rows - 1) v[r][c] = down;
        visit(i + 1);
      }
    }
    if (c < cols - 1) h[r][c] = 0;
    if (r < rows - 1) v[r][c] = 0;
  };
  visit(0);
  return out;
}

describe("agrees with brute force on random small boards", () => {
  it("matches the exhaustive verdict on 1000 boards", () => {
    const rand = rng(3232);
    const pick = (n: number) => Math.floor(rand() * n);
    const seen = { none: 0, unique: 0, multiple: 0, unknown: 0 };
    let bent = 0;
    for (let i = 0; i < 1000; i++) {
      const [rows, cols] = [[3, 3], [3, 4], [4, 3], [4, 4], [3, 5], [2, 6]][pick(6)];
      const cells = Array.from({ length: rows }, () => Array.from({ length: cols }, (): number => (rand() < 0.1 ? 1 : 0)));
      const free = cells.flatMap((row, r) => row.flatMap((x, c) => (x === 0 ? [[r, c]] : [])));
      // Few codes, so that three or four alike can pair up in different ways.
      for (let n = 1 + pick(3); n > 0 && free.length > 1; n--) {
        const code = [10, 11, 60][pick(3)];
        for (let k = 0; k < 2; k++) {
          const [[r, c]] = free.splice(pick(free.length), 1);
          cells[r][c] = code;
        }
      }
      const expected = bruteForce(cells);
      const want = expected.length === 0 ? "none" : expected.length === 1 ? "unique" : "multiple";
      const { verdict, solution } = classifyBalanceLink({ cells });
      expect({ cells, verdict }).toEqual({ cells, verdict: want });
      if (want === "unique") expect(solution).toEqual(expected[0]);
      expect(classifyAndSolve(BalanceLinkModel.fromCanon({ cells })).verdict).toBe(want);
      seen[verdict]++;
      if (solution && solution.edges.h.flat().includes(1) && solution.edges.v.flat().includes(1)) bent++;
    }
    for (const n of [seen.none, seen.unique, seen.multiple, bent]) expect(n).toBeGreaterThan(50);
  }, 60_000);
});

describe("sample boards (docs/balance-link)", () => {
  for (const [name, cells] of Object.entries(boards)) {
    it(`proves '${name}' unique`, () => {
      const { verdict, solution } = classifyBalanceLink({ cells }, { deadline: Date.now() + 15_000 });
      expect(verdict).toBe("unique");
      expect(isValid(cells, solution!)).toBe(true);
    }, 30_000);
  }
});

describe("gate()", () => {
  // The rule sheet's example.
  const cells = [
    [0, 0, 0, 60],
    [11, 1, 11, 0],
    [0, 60, 0, 0],
    [41, 0, 0, 41],
  ];

  it("returns the BalanceLinkAnswer shape for the rule sheet's example", () => {
    expect(gate(32, { cells })).toEqual({
      verdict: "unique",
      solution: {
        edges: {
          h: [[1, 1, 0], [0, 0, 0], [0, 1, 1], [1, 1, 1]],
          v: [[1, 0, 1, 1], [0, 0, 0, 1], [0, 0, 0, 0]],
        },
      },
    });
  });

  it("none without symbols, with one left over, or with ends no mirror swaps", () => {
    expect(gate(32, { cells: [[0, 0], [0, 0]] })!.verdict).toBe("none");
    expect(gate(32, { cells: [[10, 10, 10]] })!.verdict).toBe("none");
    expect(gate(32, { cells: [[10, 0, 0], [0, 0, 10]] })!.verdict).toBe("none");
  });

  it("is 'unknown' when the budget runs out", () => {
    expect(gate(32, { cells }, { deadline: Date.now() - 1 })).toEqual({ verdict: "unknown", solution: null });
  });
});
