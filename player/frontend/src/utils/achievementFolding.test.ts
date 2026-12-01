import { describe, expect, it } from "vitest";
import type { ProfileAchievement } from "../api/client";
import { foldAchievements, unlockTitle } from "./achievementFolding";

const level = (series: string, category: string, tier: number, threshold: number, unlocked: boolean): ProfileAchievement => ({
  id: `${series}_${threshold}`,
  name: `${series} ${threshold}`,
  description: "",
  icon: "🧩",
  category,
  series,
  tier,
  threshold,
  unlocked,
  unlockedAt: unlocked ? "2026-01-01" : null,
});

describe("foldAchievements", () => {
  const achievements = [
    level("total_solved", "total", 2, 5, false),
    level("total_solved", "total", 1, 1, true),
    level("type_1", "type", 1, 1, true),
    level("type_1", "type", 2, 3, false),
    level("type_2", "type", 1, 1, false),
    level("type_3", "type", 1, 1, true),
    level("type_3", "type", 2, 3, true),
  ];
  const series = [
    { id: "total_solved", name: "Puzzles solved", category: "total", progress: 3 },
    { id: "type_1", name: "Akari", category: "type", progress: 1 },
    { id: "type_2", name: "Hashi", category: "type", progress: 0 },
    { id: "type_3", name: "LITS", category: "type", progress: 4 },
  ];

  it("folds levels into one row with the highest reached and the next", () => {
    const [total] = foldAchievements(achievements, series);
    expect(total.label).toBe("Solving");
    expect(total.rows).toHaveLength(1);
    const row = total.rows[0];
    expect(row.levels.map((l) => l.tier)).toEqual([1, 2]);
    expect(row.reached).toBe(1);
    expect(row.current?.threshold).toBe(1);
    expect(row.next?.threshold).toBe(5);
  });

  it("sorts per-type by progress and sets types not started apart", () => {
    const type = foldAchievements(achievements, series).find((s) => s.category === "type")!;
    expect(type.rows.map((r) => r.name)).toEqual(["LITS", "Akari"]);
    expect(type.notStarted.map((r) => r.name)).toEqual(["Hashi"]);
    expect(type.rows[0].next).toBeNull();
    expect([type.unlocked, type.total]).toEqual([3, 5]);
  });

  it("drops categories with no achievements", () => {
    expect(foldAchievements(achievements, series).map((s) => s.category)).toEqual(["total", "type"]);
  });
});

describe("unlockTitle", () => {
  it("names the series level for multi-level series", () => {
    expect(unlockTitle({ name: "Dedicated", seriesName: "Puzzles solved", tier: 3, tierCount: 5 })).toBe("Puzzles solved: Level 3 · Dedicated");
    expect(unlockTitle({ name: "Fearless", seriesName: "Super-Hard puzzles", tier: 1, tierCount: 1 })).toBe("Fearless");
    expect(unlockTitle({ name: "Old" })).toBe("Old");
  });
});
