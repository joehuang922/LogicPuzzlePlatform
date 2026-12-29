import { describe, it, expect } from "vitest";
import { classify, countSolutions, solve } from "../../drivers";
import { gate } from "../../gate";
import { rng } from "../../testing/rng";
import { SinkaminoCanon, SinkaminoModel } from "./model";
import { classifySinkamino } from "./sat";
import boards from "./fixtures.json";

/** Rows of '.' white, '#' black, 'o' given; arrows as "r,c r,c ..." from tail to head. */
function canon(cells: string[], arrows: string[]): SinkaminoCanon {
  return {
    cells: cells.map((row) => [...row].map((x) => ".#o".indexOf(x))),
    arrows: arrows.map((a) => a.split(" ").map((p) => p.split(",").map(Number))),
  };
}

/** Independent rule check, written from the rules rather than the model. `on[r][c]` = square. */
function isValid(c: SinkaminoCanon, on: boolean[][]): boolean {
  // Two islands per arrow take two squares on it; this turns most candidates away at once.
  if (c.arrows.some((arrow) => arrow.filter(([r, k]) => on[r][k]).length < 2)) return false;
  // Islands, by merging labels until nothing changes.
  const label = on.map((row, r) => row.map((s, k) => (s ? r * row.length + k + 1 : 0)));
  for (let changed = true; changed; ) {
    changed = false;
    label.forEach((row, r) =>
      row.forEach((v, k) => {
        for (const w of [label[r + 1]?.[k], row[k + 1]]) {
          if (!v || !w || v === w) continue;
          const [low, high] = [Math.min(v, w), Math.max(v, w)];
          label.forEach((q) => q.forEach((x, i) => x === high && (q[i] = low)));
          changed = true;
        }
      }),
    );
  }
  const shape = (id: number) => label.flatMap((row, r) => row.flatMap((v, k) => (v === id ? [[r, k]] : [])));
  const crossings = new Map<number, number>();
  for (const v of label.flat()) if (v) crossings.set(v, 0);
  for (const arrow of c.arrows) {
    const ids = arrow.map(([r, k]) => label[r][k]).filter((v) => v > 0);
    if (ids.length < 2) return false;
    for (const id of ids) crossings.set(id, crossings.get(id)! + 1);
    for (let i = 1; i < ids.length; i++) {
      const [small, big] = [shape(ids[i - 1]), shape(ids[i])];
      if (big.length !== small.length + 1) return false;
      const has = new Set(big.map(String));
      const fits = big.some(([r, k]) => small.every(([y, x]) => has.has(String([y - small[0][0] + r, x - small[0][1] + k]))));
      if (!fits) return false;
    }
  }
  return [...crossings.values()].every((n) => n === 1);
}

/** Every answer, by trying each set of squares on the white cells. */
function bruteForce(c: SinkaminoCanon): number[][][] {
  const white = c.cells.flatMap((row, r) => row.flatMap((v, k) => (v === 0 ? [[r, k]] : [])));
  const out: number[][][] = [];
  for (let mask = 0; mask < 1 << white.length; mask++) {
    const on = c.cells.map((row) => row.map((v) => v === 2));
    white.forEach(([r, k], i) => (on[r][k] = ((mask >> i) & 1) === 1));
    if (isValid(c, on)) out.push(on.map((row, r) => row.map((s, k) => (s && c.cells[r][k] === 0 ? 1 : 0))));
  }
  return out;
}

describe("small boards", () => {
  // The example in docs/sinkamino.
  const example = canon(["o....", ".#...", "....o"], ["0,0 0,1 0,2 0,3 0,4"]);

  it("the docs' example has the answer given there, among others", () => {
    const answers = bruteForce(example);
    expect(answers).toContainEqual([[0, 0, 1, 0, 1], [0, 0, 1, 0, 1], [0, 0, 0, 0, 0]]);
    expect(classifySinkamino(example).verdict).toBe(answers.length === 1 ? "unique" : "multiple");
  });

  it("no answer when a square sits where two arrows cross", () => {
    expect(classifySinkamino(canon(["...", ".o.", "..."], ["1,0 1,1 1,2", "0,1 1,1 2,1"])).verdict).toBe("none");
  });

  it("no answer without an arrow, or with a malformed one", () => {
    expect(classifySinkamino(canon(["o."], [])).verdict).toBe("none");
    expect(classifySinkamino(canon(["...."], ["0,0 0,2"])).verdict).toBe("none");
    expect(classifySinkamino(canon(["..#"], ["0,0 0,1 0,2"])).verdict).toBe("none");
  });

  it("the plain model agrees with brute force", () => {
    expect(countSolutions(SinkaminoModel.fromCanon(canon(["o..", "..."], ["0,0 0,1 0,2"])), 100)).toBe(
      bruteForce(canon(["o..", "..."], ["0,0 0,1 0,2"])).length,
    );
    expect(classify(SinkaminoModel.fromCanon(canon(["o."], [])))).toBe("none");
  });
});

describe("agrees with brute force on random small boards", () => {
  const rand = rng(3131);
  const pick = (n: number) => Math.floor(rand() * n);

  /** A self-avoiding walk over free cells, or null when it gets stuck too soon. */
  const walk = (cells: number[][], length: number, used: Set<string>): number[][] | null => {
    const trail = [[pick(cells.length), pick(cells[0].length)]];
    const free = ([r, k]: number[]) => cells[r]?.[k] === 0 && !used.has(`${r},${k}`) && !trail.some(([y, x]) => y === r && x === k);
    if (cells[trail[0][0]][trail[0][1]] !== 0 || used.has(String(trail[0]))) return null;
    while (trail.length < length) {
      const [r, k] = trail[trail.length - 1];
      const open = [[r + 1, k], [r - 1, k], [r, k + 1], [r, k - 1]].filter(free);
      if (open.length === 0) break;
      trail.push(open[pick(open.length)]);
    }
    return trail.length >= 3 ? trail : null;
  };

  it("matches the exhaustive verdict on 400 boards", () => {
    const seen = { none: 0, unique: 0, multiple: 0, unknown: 0 };
    for (let i = 0; i < 400; i++) {
      const [rows, cols] = [[3, 4], [4, 3], [3, 5], [2, 6]][pick(4)];
      const cells = Array.from({ length: rows }, () => Array.from({ length: cols }, (): number => (rand() < 0.12 ? 1 : 0)));
      const used = new Set<string>();
      const arrows: number[][][] = [];
      for (let t = 0; t < 1 + pick(2); t++) {
        const trail = walk(cells, 3 + pick(4), used);
        if (!trail) continue;
        // Now and then let the next arrow cross this one.
        if (rand() < 0.8) for (const p of trail) used.add(String(p));
        arrows.push(trail);
      }
      if (arrows.length === 0) continue;
      const open: SinkaminoCanon = { cells, arrows };
      const answers = bruteForce(open);
      if (answers.length > 0 && rand() < 0.9) {
        // Give away part of one answer, which often leaves only that one.
        const answer = answers[pick(answers.length)];
        answer.forEach((row, r) => row.forEach((s, k) => s && rand() < 0.6 && (cells[r][k] = 2)));
      } else {
        for (let n = pick(3); n > 0; n--) {
          const [r, k] = [pick(rows), pick(cols)];
          if (cells[r][k] === 0) cells[r][k] = 2;
        }
      }
      const expected = bruteForce(open);
      const { verdict, solution } = classifySinkamino(open);
      const want = expected.length === 0 ? "none" : expected.length === 1 ? "unique" : "multiple";
      expect({ open, verdict }).toEqual({ open, verdict: want });
      if (want === "unique") expect(solution).toEqual({ states: expected[0] });
      seen[verdict]++;
    }
    for (const n of [seen.none, seen.unique, seen.multiple]) expect(n).toBeGreaterThan(20);
  }, 60_000);
});

describe("sample boards (docs/sinkamino)", () => {
  for (const [name, b] of Object.entries(boards)) {
    it(`proves '${name}' unique`, () => {
      const c = canon(b.cells, b.arrows);
      const { verdict, solution } = classifySinkamino(c, { deadline: Date.now() + 15_000 });
      expect(verdict).toBe("unique");
      expect(isValid(c, c.cells.map((row, r) => row.map((v, k) => v === 2 || solution!.states[r][k] === 1)))).toBe(true);
    }, 30_000);
  }
});

describe("gate()", () => {
  const c = canon(["o..", "#.o"], ["0,0 0,1 0,2"]);

  it("returns the SinkaminoAnswer shape for a unique puzzle", () => {
    expect(bruteForce(c)).toEqual([[[0, 0, 1], [0, 0, 0]]]);
    expect(gate(31, c)).toEqual({ verdict: "unique", solution: { states: [[0, 0, 1], [0, 0, 0]] } });
    expect(solve(SinkaminoModel.fromCanon(c))).toEqual({ states: [[0, 0, 1], [0, 0, 0]] });
  });

  it("is 'unknown' when the budget runs out", () => {
    expect(gate(31, c, { deadline: Date.now() - 1 })).toEqual({ verdict: "unknown", solution: null });
  });
});
