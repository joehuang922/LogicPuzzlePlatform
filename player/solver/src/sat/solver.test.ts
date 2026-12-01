import { describe, it, expect } from "vitest";
import { SatSolver, lit, exactly } from "./solver";
import { SearchBudgetExceeded } from "../drivers";

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const holds = (clauses: number[][], assign: (v: number) => boolean) =>
  clauses.every((c) => c.some((l) => assign(l >> 1) === !(l & 1)));

/** Models of a small formula by brute force. */
function bruteModels(n: number, clauses: number[][]): number {
  let count = 0;
  for (let m = 0; m < 1 << n; m++) if (holds(clauses, (v) => ((m >> v) & 1) === 1)) count++;
  return count;
}

describe("SatSolver", () => {
  it("agrees with brute force on random 3-SAT, and its models satisfy every clause", () => {
    const rand = rng(1);
    let sat = 0;
    let unsat = 0;
    for (let i = 0; i < 400; i++) {
      const n = 4 + Math.floor(rand() * 9);
      const m = Math.floor(n * (3 + rand() * 3)); // around the 4.26 threshold
      const clauses = Array.from({ length: m }, () =>
        Array.from({ length: 3 }, () => lit(Math.floor(rand() * n), rand() < 0.5))
      );
      const s = new SatSolver();
      s.newVars(n);
      clauses.forEach((c) => s.addClause(c));
      const result = s.solve();
      const models = bruteModels(n, clauses);
      expect(result, JSON.stringify(clauses)).toBe(models > 0);
      if (result) {
        expect(holds(clauses, (v) => s.value(v))).toBe(true);
        sat++;
      } else unsat++;
    }
    expect(sat).toBeGreaterThan(50);
    expect(unsat).toBeGreaterThan(50);
  });

  it("counts models exactly with blocking clauses between solves", () => {
    const rand = rng(2);
    for (let i = 0; i < 100; i++) {
      const n = 3 + Math.floor(rand() * 6);
      const clauses = Array.from({ length: Math.floor(n * 2) }, () =>
        Array.from({ length: 3 }, () => lit(Math.floor(rand() * n), rand() < 0.5))
      );
      const s = new SatSolver();
      s.newVars(n);
      clauses.forEach((c) => s.addClause(c));
      let count = 0;
      while (s.solve()) {
        count++;
        s.addClause(Array.from({ length: n }, (_, v) => lit(v, s.value(v))));
      }
      expect(count).toBe(bruteModels(n, clauses));
    }
  });

  it("proves a pigeonhole instance unsatisfiable (7 pigeons, 6 holes)", () => {
    const s = new SatSolver();
    const P = 7;
    const H = 6;
    s.newVars(P * H);
    const x = (p: number, h: number) => p * H + h;
    for (let p = 0; p < P; p++) s.addClause(Array.from({ length: H }, (_, h) => lit(x(p, h))));
    for (let h = 0; h < H; h++)
      for (let p = 0; p < P; p++) for (let q = p + 1; q < P; q++) s.addClause([lit(x(p, h), true), lit(x(q, h), true)]);
    expect(s.solve()).toBe(false);
  });

  it("encodes exactly-k on small sets", () => {
    for (let n = 1; n <= 4; n++) {
      for (let k = 0; k <= n; k++) {
        const s = new SatSolver();
        s.newVars(n);
        exactly(s, Array.from({ length: n }, (_, v) => lit(v)), k);
        let count = 0;
        while (s.solve()) {
          const on = Array.from({ length: n }, (_, v) => s.value(v)).filter(Boolean).length;
          expect(on).toBe(k);
          count++;
          s.addClause(Array.from({ length: n }, (_, v) => lit(v, s.value(v))));
        }
        const binom = (a: number, b: number): number => (b === 0 || b === a ? 1 : binom(a - 1, b - 1) + binom(a - 1, b));
        expect(count).toBe(binom(n, k));
      }
    }
  });

  it("throws the budget error past its deadline", () => {
    const s = new SatSolver();
    const P = 11;
    const H = 10;
    s.newVars(P * H);
    const x = (p: number, h: number) => p * H + h;
    for (let p = 0; p < P; p++) s.addClause(Array.from({ length: H }, (_, h) => lit(x(p, h))));
    for (let h = 0; h < H; h++)
      for (let p = 0; p < P; p++) for (let q = p + 1; q < P; q++) s.addClause([lit(x(p, h), true), lit(x(q, h), true)]);
    expect(() => s.solve(Date.now() + 50)).toThrow(SearchBudgetExceeded);
  });
});
