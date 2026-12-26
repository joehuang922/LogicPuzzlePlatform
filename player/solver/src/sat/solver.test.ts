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

  it("stays correct when learnt clauses are dropped and the arena compacted", () => {
    // A tiny learnt-clause floor makes reduction (and arena compaction) run constantly.
    const rand = rng(3);
    let sat = 0;
    let unsat = 0;
    for (let i = 0; i < 300; i++) {
      const n = 10 + Math.floor(rand() * 7);
      const m = Math.floor(n * (3.8 + rand() * 1.2));
      const clauses = Array.from({ length: m }, () =>
        Array.from({ length: 3 }, () => lit(Math.floor(rand() * n), rand() < 0.5))
      );
      const s = new SatSolver({ minLearnts: 1 });
      s.newVars(n);
      clauses.forEach((c) => s.addClause(c));
      let count = 0;
      while (s.solve()) {
        expect(holds(clauses, (v) => s.value(v))).toBe(true);
        count++;
        s.addClause(Array.from({ length: n }, (_, v) => lit(v, s.value(v))));
      }
      expect(count, JSON.stringify(clauses)).toBe(bruteModels(n, clauses));
      if (count > 0) sat++;
      else unsat++;
    }
    expect(sat).toBeGreaterThan(30);
    expect(unsat).toBeGreaterThan(30);
  });

  it("proves pigeonhole 8-in-7 unsatisfiable while reducing constantly", () => {
    const s = new SatSolver({ minLearnts: 10 });
    const P = 8;
    const H = 7;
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

  it("encodes exactly-1 of many literals without enumerating every subset", () => {
    // "At least 1 of 40" is one clause; unpruned, the subset walk took 2^40 steps.
    const s = new SatSolver();
    s.newVars(40);
    const t = Date.now();
    exactly(s, Array.from({ length: 40 }, (_, v) => lit(v)), 1);
    expect(Date.now() - t).toBeLessThan(1_000);
    expect(s.solve()).toBe(true);
    expect(Array.from({ length: 40 }, (_, v) => s.value(v)).filter(Boolean).length).toBe(1);
  });

  it("adds variables one at a time in linear time", () => {
    const s = new SatSolver();
    const t = Date.now();
    for (let v = 0; v < 50_000; v++) s.newVars(1);
    expect(Date.now() - t).toBeLessThan(2_000);
    expect(s.varCount).toBe(50_000);
    s.addClause([lit(49_999, true)]);
    s.addClause([lit(0), lit(49_999)]);
    expect(s.solve()).toBe(true);
    expect(s.value(0)).toBe(true);
  });

  it("solves under assumptions without keeping them", () => {
    // x0 -> x1 -> ... -> x9, and x9 -> not x5.
    const s = new SatSolver();
    s.newVars(10);
    for (let v = 0; v < 9; v++) s.addClause([lit(v, true), lit(v + 1)]);
    s.addClause([lit(9, true), lit(5, true)]);
    expect(s.solve(undefined, [lit(5)])).toBe(false);
    expect(s.solve(undefined, [lit(6), lit(5, true)])).toBe(true);
    expect([5, 6, 9].map((v) => s.value(v))).toEqual([false, true, true]);
    expect(s.solve(undefined, [lit(2), lit(2, true)])).toBe(false);
    expect(s.solve()).toBe(true);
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
