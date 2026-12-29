import { describe, it, expect } from "vitest";
import { gate } from "../../gate";
import { Dice, agreesWithBruteForce } from "../../testing/bruteForce";
import { Loop, allLoops } from "../../testing/loops";
import { SlalomCanon, SlalomTrail, classifySlalom } from "./sat";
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

describe("Slalom", () => {
  const loops = [[3, 4], [4, 4], [4, 5]].flatMap(([rows, cols]) => allLoops(rows, cols).map((loop) => ({ rows, cols, loop })));

  it.each(Object.keys(boards) as (keyof typeof boards)[])("proves the %s board unique", (name) => {
    const c = fixture(name);
    const { verdict, solution } = classifySlalom(c);
    expect(verdict).toBe("unique");
    expect(isValidSolution(c, solution!.trail)).toBe(true);
  }, 30_000);

  it("stores the answer in the SlalomAnswer shape", () => {
    const c = fixture("easy");
    const result = gate(10, c);
    expect(result?.verdict).toBe("unique");
    const { trail } = result!.solution as { trail: SlalomTrail };
    expect(trail.h).toHaveLength(10);
    expect(trail.h[0]).toHaveLength(9);
    expect(trail.v).toHaveLength(9);
    expect(isValidSolution(c, trail)).toBe(true);
  });

  it("is 'unknown' when the budget runs out", () => {
    expect(gate(10, fixture("giant"), { deadline: Date.now() - 1 })).toEqual({ verdict: "unknown", solution: null });
  });

  it("finds several loops once the gate numbers are dropped", () => {
    const c = fixture("vol194-4");
    for (const g of c.gates) g.number = null;
    expect(classifySlalom(c).verdict).toBe("multiple");
  });

  it.each<[string, (c: SlalomCanon) => void]>([
    ["two numbers are swapped", (c) => ([c.gates[0].number, c.gates[1].number] = [3, 2])],
    ["gateCount disagrees with the gates", (c) => (c.gateCount = 9)],
    ["two gates claim the same number", (c) => (c.gates[2].number = 2)],
    ["the start is a wall", (c) => (c.cells[0][0] = 1)],
  ])("finds no loop when %s", (_, spoil) => {
    const c = fixture("easy");
    spoil(c);
    expect(classifySlalom(c)).toEqual({ verdict: "none", solution: null });
  });

  agreesWithBruteForce("random boards", { boards: 2000, seed: 10 }, classifySlalom, (dice) => {
    let canon: SlalomCanon | null = null;
    while (!canon) canon = dice.rand() < 0.25 ? randomBoard(3 + dice.pick(2), 3 + dice.pick(3), dice.rand) : boardAround(loops[dice.pick(loops.length)], dice);
    return { canon, answers: bruteForce(canon) };
  });
});

/**
 * A board that a given loop solves: some cells off it are walls, and gates are wall-to-wall
 * runs that it crosses once, numbered in its order. Now and then a number is wrong.
 */
function boardAround({ rows, cols, loop }: { rows: number; cols: number; loop: Loop }, { rand, pick }: Dice): SlalomCanon | null {
  const on = new Set(loop.map(([r, c]) => `${r},${c}`));
  const cells = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => Number(!on.has(`${r},${c}`) && rand() < 0.5)));
  const from = pick(loop.length);
  const walk = [...loop.slice(from), ...loop.slice(0, from)];
  const taken = new Set<string>();
  const gates: SlalomCanon["gates"] = [];
  walk.forEach(([r, c], i) => {
    const [y, x] = walk[(i + 1) % walk.length];
    const [b, a] = walk[(i + walk.length - 1) % walk.length];
    // The loop goes straight on here, and a gate lies across it.
    if (i === 0 || y - r !== r - b || x - c !== c - a || rand() < 0.3) return;
    const [dr, dc] = y === r ? [1, 0] : [0, 1];
    const ends = [-1, 1].map((way) => {
      let k = 0;
      while (cells[r + way * (k + 1) * dr]?.[c + way * (k + 1) * dc] === 0) k++;
      return way * k;
    });
    const run = Array.from({ length: ends[1] - ends[0] + 1 }, (_, k) => `${r + (ends[0] + k) * dr},${c + (ends[0] + k) * dc}`);
    if (run.filter((cell) => on.has(cell)).length > 1 || run.some((cell) => taken.has(cell))) return;
    run.forEach((cell) => taken.add(cell));
    const at = dr ? r : c;
    gates.push({ orientation: dr ? "v" : "h", line: dr ? c : r, from: at + ends[0], to: at + ends[1], number: null });
  });
  const share = [0, 0.4, 1][pick(3)];
  gates.forEach((g, i) => (g.number = rand() < share ? i + 1 : null));
  if (rand() < 0.15 && gates.length > 1) [gates[0].number, gates[1].number] = [gates[1].number, gates[0].number];
  if (gates.length === 0) return null;
  return { cells, start: { row: walk[0][0], col: walk[0][1] }, gateCount: gates.length, gates };
}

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

/** Up to two answers, by walking every simple loop through the start. */
function bruteForce(c: SlalomCanon): { trail: SlalomTrail }[] {
  const rows = c.cells.length;
  const cols = c.cells[0].length;
  const seen = new Set<string>();
  const onPath = new Set<string>();
  const h = Array.from({ length: rows }, () => Array<number>(cols - 1).fill(0));
  const v = Array.from({ length: rows - 1 }, () => Array<number>(cols).fill(0));
  const found: { trail: SlalomTrail }[] = [];
  const { row: sr, col: sc } = c.start;
  const setEdge = (a: [number, number], b: [number, number], x: number) => {
    if (a[0] === b[0]) h[a[0]][Math.min(a[1], b[1])] = x;
    else v[Math.min(a[0], b[0])][a[1]] = x;
  };
  const dfs = (cur: [number, number], len: number) => {
    if (found.length >= 2) return;
    for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const nxt: [number, number] = [cur[0] + dr, cur[1] + dc];
      if (nxt[0] < 0 || nxt[1] < 0 || nxt[0] >= rows || nxt[1] >= cols || c.cells[nxt[0]][nxt[1]]) continue;
      if (nxt[0] === sr && nxt[1] === sc) {
        if (len < 3) continue;
        setEdge(cur, nxt, 1);
        const key = JSON.stringify([h, v]);
        if (!seen.has(key)) {
          seen.add(key);
          if (isValidSolution(c, { h, v })) found.push({ trail: structuredClone({ h, v }) });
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
  return found;
}
