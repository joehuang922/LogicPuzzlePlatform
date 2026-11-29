import { describe, it, expect } from "vitest";
import { classify, solve } from "../../drivers";
import { gate } from "../../gate";
import { SlalomModel, SlalomCanon, SlalomTrail } from "./model";
import boards from "./fixtures.json";

type Gate = [string, number, number, number, number | null];
interface Fixture {
  rows: number;
  cols: number;
  start: number[];
  walls: number[][];
  gates: Gate[];
}

function canon(f: Fixture): SlalomCanon {
  const cells = Array.from({ length: f.rows }, () => Array<number>(f.cols).fill(0));
  for (const [r, c] of f.walls) cells[r][c] = 1;
  return {
    cells,
    start: { row: f.start[0], col: f.start[1] },
    gateCount: f.gates.length,
    gates: f.gates.map(([orientation, line, from, to, number]) => ({
      orientation: orientation as "h" | "v", line, from, to, number,
    })),
  };
}

const fixture = (name: keyof typeof boards) => canon(boards[name] as unknown as Fixture);
const model = (c: SlalomCanon) => SlalomModel.fromCanon(c);
/** PROBE_MS (3s) plus one probe's propagation, with room for a slow CI machine. */
const PROBE_CEILING_MS = 6_000;

/**
 * Independent rule check, a transcription of the web `validateSolution`
 * (frontend/src/components/SlalomBoard.tsx) plus the Android engine's stricter rules:
 * one loop through the start, no walls, never along a gate, each gate entered once, and
 * the numbered gates in order in one of the two directions.
 */
function isValidSolution(c: SlalomCanon, { h, v }: SlalomTrail): boolean {
  const rows = c.cells.length;
  const cols = c.cells[0].length;
  const nbrs = (r: number, k: number): [number, number][] => {
    const out: [number, number][] = [];
    if (k < cols - 1 && h[r][k]) out.push([r, k + 1]);
    if (k > 0 && h[r][k - 1]) out.push([r, k - 1]);
    if (r < rows - 1 && v[r][k]) out.push([r + 1, k]);
    if (r > 0 && v[r - 1][k]) out.push([r - 1, k]);
    return out;
  };
  let loopCells = 0;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const d = nbrs(r, k).length;
      if (d === 0) continue;
      if (d !== 2 || c.cells[r][k] === 1) return false;
      loopCells++;
    }
  }
  const start: [number, number] = [c.start.row, c.start.col];
  if (nbrs(...start).length !== 2) return false;
  const path: [number, number][] = [start];
  let prev: [number, number] | null = null;
  let cur = start;
  for (;;) {
    const next = nbrs(...cur).find(([r, k]) => !prev || r !== prev[0] || k !== prev[1])!;
    if (next[0] === start[0] && next[1] === start[1]) break;
    path.push(next);
    prev = cur;
    cur = next;
    if (path.length > loopCells) return false;
  }
  if (path.length !== loopCells) return false;

  const covers = (g: SlalomCanon["gates"][number], r: number, k: number) =>
    g.orientation === "v" ? k === g.line && r >= g.from && r <= g.to : r === g.line && k >= g.from && k <= g.to;
  const order: number[] = [];
  for (let i = 0; i < path.length; i++) {
    const a = path[i];
    const b = path[(i + 1) % path.length];
    if (c.gates.some((g) => covers(g, ...a) && covers(g, ...b))) return false;
    const horizontal = a[0] === b[0];
    c.gates.forEach((g, gi) => {
      if ((g.orientation === "v") === horizontal && covers(g, ...b)) order.push(gi);
    });
  }
  if (order.length !== c.gateCount || new Set(order).size !== order.length) return false;
  const inOrder = (o: number[]) => o.every((gi, i) => c.gates[gi].number === null || c.gates[gi].number === i + 1);
  return inOrder(order) || inOrder([...order].reverse());
}

describe("SlalomModel", () => {
  for (const name of (Object.keys(boards) as (keyof typeof boards)[]).filter((n) => n !== "giant")) {
    it(`solves the ${name} sample uniquely`, () => {
      const c = fixture(name);
      expect(classify(model(c))).toBe("unique");
      const sol = solve(model(c));
      expect(sol).not.toBeNull();
      expect(isValidSolution(c, sol!)).toBe(true);
    });
  }

  it("stays within its time on the 45x31 sample", () => {
    // Unique (about 2.5 minutes of search here), far past the gate's budget: the gate
    // must come back "unknown" on time, never a wrong verdict, and building the model
    // (probing, which the budget doesn't cover) must stay short.
    const t0 = Date.now();
    const m = model(fixture("giant"));
    expect(Date.now() - t0).toBeLessThan(PROBE_CEILING_MS);
    expect(classify(m, { maxNodes: 50 })).toBe("unknown");
  }, 60_000);

  it("gate() stores the answer in the SlalomAnswer shape", () => {
    const c = fixture("easy");
    const result = gate(10, c);
    expect(result?.verdict).toBe("unique");
    const { trail } = result!.solution as { trail: SlalomTrail };
    expect(trail.h).toHaveLength(10);
    expect(trail.h[0]).toHaveLength(9);
    expect(trail.v).toHaveLength(9);
    expect(isValidSolution(c, trail)).toBe(true);
  });

  it("finds several loops once the gate numbers are dropped", () => {
    const c = fixture("vol194-4");
    for (const g of c.gates) g.number = null;
    expect(classify(model(c))).toBe("multiple");
  });

  it("rejects a misread number that no loop can satisfy", () => {
    const c = fixture("easy");
    // Swap the 2 and 3: the two top gates are then in an impossible order.
    c.gates[0].number = 3;
    c.gates[1].number = 2;
    const verdict = classify(model(c));
    expect(["none", "multiple"]).toContain(verdict);
    if (verdict === "multiple") return;
    expect(solve(model(c))).toBeNull();
  });

  it("is unsolvable when gateCount disagrees with the gates", () => {
    const c = fixture("easy");
    c.gateCount = 9;
    expect(classify(model(c))).toBe("none");
  });

  it("is unsolvable when two gates claim the same number", () => {
    const c = fixture("easy");
    c.gates[2].number = 2;
    expect(classify(model(c))).toBe("none");
  });

  it("is unsolvable when the start is a wall", () => {
    const c = fixture("easy");
    c.cells[0][0] = 1;
    expect(classify(model(c))).toBe("none");
  });

  it("handles a tiny loop with one gate", () => {
    // 2x3, start top-left, one vertical gate in the middle column of the top row.
    const c: SlalomCanon = {
      cells: [[0, 0, 0], [0, 1, 0]],
      start: { row: 0, col: 0 },
      gateCount: 1,
      gates: [{ orientation: "v", line: 1, from: 0, to: 0, number: 1 }],
    };
    // The bottom middle is a wall, so no loop exists through the gate.
    expect(classify(model(c))).toBe("none");
    c.cells[1][1] = 0;
    c.cells.push([0, 0, 0]);
    c.gates[0].to = 0;
    // 3x3: the gate cell (0,1) can only be crossed left-right, via the top row.
    const sol = solve(model(c));
    expect(sol).not.toBeNull();
    expect(isValidSolution(c, sol!)).toBe(true);
  });

  it("agrees with brute force on random small boards", () => {
    let seed = 12345;
    const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000);
    const tally: Record<string, number> = {};
    for (let t = 0; t < 400; t++) {
      const rows = 3 + Math.floor(rand() * 2);
      const cols = 3 + Math.floor(rand() * 3);
      const c = randomBoard(rows, cols, rand);
      if (!c) continue;
      const expected = bruteForce(c);
      const verdict = classify(model(c));
      tally[verdict] = (tally[verdict] ?? 0) + 1;
      expect({ board: JSON.stringify(c), verdict }).toEqual({ board: JSON.stringify(c), verdict: expected });
      if (verdict === "unique") expect(isValidSolution(c, solve(model(c))!)).toBe(true);
    }
    // The generator must reach every verdict, or the check proves little.
    expect(Object.keys(tally).sort()).toEqual(["multiple", "none", "unique"]);
  });
});

/**
 * A random board with wall-to-wall gates (as the editor and parser make them): walls at
 * random, then up to four gates, each the maximal run of open cells through a random
 * cell along a random direction, never sharing a cell with another gate. A third of the
 * time the start sits on a gate. Numbers are random distinct positions.
 */
function randomBoard(rows: number, cols: number, rand: () => number): SlalomCanon | null {
  const cells = Array.from({ length: rows }, () => Array.from({ length: cols }, () => (rand() < 0.15 ? 1 : 0)));
  const used = new Set<string>();
  const gates: SlalomCanon["gates"] = [];
  const want = 1 + Math.floor(rand() * 4);
  for (let tries = 0; tries < 20 && gates.length < want; tries++) {
    const r = Math.floor(rand() * rows);
    const k = Math.floor(rand() * cols);
    if (cells[r][k]) continue;
    const vertical = rand() < 0.5;
    const open = (i: number) => (vertical ? i >= 0 && i < rows && !cells[i][k] : i >= 0 && i < cols && !cells[r][i]);
    let from = vertical ? r : k;
    let to = from;
    while (open(from - 1)) from--;
    while (open(to + 1)) to++;
    const run: string[] = [];
    for (let i = from; i <= to; i++) run.push(vertical ? `${i},${k}` : `${r},${i}`);
    if (run.some((x) => used.has(x))) continue;
    run.forEach((x) => used.add(x));
    gates.push({ orientation: vertical ? "v" : "h", line: vertical ? k : r, from, to, number: null });
  }
  if (gates.length === 0) return null;
  const positions = gates.map((_, i) => i + 1).sort(() => rand() - 0.5);
  gates.forEach((g, i) => {
    if (rand() < 0.5) g.number = positions[i];
  });
  const free: [number, number][] = [];
  const onGate: [number, number][] = [];
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      if (cells[r][k]) continue;
      (used.has(`${r},${k}`) ? onGate : free).push([r, k]);
    }
  }
  const pool = onGate.length && rand() < 0.33 ? onGate : free;
  if (pool.length === 0) return null;
  const [sr, sc] = pool[Math.floor(rand() * pool.length)];
  return { cells, start: { row: sr, col: sc }, gateCount: gates.length, gates };
}

/** "unique" / "multiple" / "none" by enumerating every simple loop through the start. */
function bruteForce(c: SlalomCanon): string {
  const rows = c.cells.length;
  const cols = c.cells[0].length;
  const seen = new Set<string>();
  const onPath = new Set<string>();
  const h = Array.from({ length: rows }, () => Array<number>(cols - 1).fill(0));
  const v = Array.from({ length: rows - 1 }, () => Array<number>(cols).fill(0));
  let found = 0;
  const { row: sr, col: sc } = c.start;
  const setEdge = (a: [number, number], b: [number, number], x: number) => {
    if (a[0] === b[0]) h[a[0]][Math.min(a[1], b[1])] = x;
    else v[Math.min(a[0], b[0])][a[1]] = x;
  };
  const dfs = (cur: [number, number], len: number) => {
    if (found >= 2) return;
    for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const nxt: [number, number] = [cur[0] + dr, cur[1] + dc];
      if (nxt[0] < 0 || nxt[1] < 0 || nxt[0] >= rows || nxt[1] >= cols || c.cells[nxt[0]][nxt[1]]) continue;
      if (nxt[0] === sr && nxt[1] === sc) {
        if (len < 3) continue;
        setEdge(cur, nxt, 1);
        const key = JSON.stringify([h, v]);
        if (!seen.has(key)) {
          seen.add(key);
          if (isValidSolution(c, { h, v })) found++;
        }
        setEdge(cur, nxt, 0);
        continue;
      }
      const id = `${nxt[0]},${nxt[1]}`;
      if (onPath.has(id)) continue;
      onPath.add(id);
      setEdge(cur, nxt, 1);
      dfs(nxt, len + 1);
      setEdge(cur, nxt, 0);
      onPath.delete(id);
    }
  };
  if (!c.cells[sr][sc]) dfs([sr, sc], 1);
  return found === 0 ? "none" : found === 1 ? "unique" : "multiple";
}
