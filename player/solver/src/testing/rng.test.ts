import { describe, it, expect } from "vitest";
import { rng } from "./rng";

describe("rng", () => {
  it("repeats for the same seed", () => {
    const [a, b] = [rng(7), rng(7)];
    for (let i = 0; i < 100; i++) expect(a()).toBe(b());
  });

  it("doesn't fall into a short loop, and spreads evenly", () => {
    const rand = rng(1919);
    const start = Array.from({ length: 4 }, rand).join();
    const last = start.split(",").map(Number);
    const tenths = new Array(10).fill(0);
    for (let i = 0; i < 200_000; i++) {
      const x = rand();
      tenths[Math.floor(x * 10)]++;
      last.push(x);
      last.shift();
      if (last.join() === start) throw new Error(`repeats after ${i}`);
    }
    for (const n of tenths) expect(Math.abs(n - 20_000)).toBeLessThan(1_000);
  });
});
