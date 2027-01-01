import { describe, expect, it, vi } from "vitest";

vi.mock("./db", () => ({ executeStatement: vi.fn() }));

import { definitionsOf, typeSeries } from "./achievements";

describe("achievement series", () => {
  it("keeps the stored per-type ids and numbers levels from 1", () => {
    const defs = definitionsOf(typeSeries([{ id: 7, jpLabel: "Masyu" }]));
    expect(defs.map((d) => d.id)).toEqual(
      [1, 3, 10, 30, 50, 100, 200, 500].map((n) => `type_7_solved_${n}`)
    );
    expect(defs[2]).toMatchObject({ series: "type_7", seriesName: "Masyu", tier: 3, tierCount: 8, threshold: 10 });
  });

  it("unlocks a level once the series measure reaches its threshold", () => {
    const [first, second] = definitionsOf(typeSeries([{ id: 7, jpLabel: "Masyu" }]));
    const stats = { totalSolved: 2, solvedByType: { 7: 2 }, typesWithSolves: 1, solvedByDifficulty: {}, completedCollections: 0, completedRelays: 0 };
    expect(first.evaluate(stats)).toBe(true);
    expect(second.evaluate(stats)).toBe(false);
  });
});
