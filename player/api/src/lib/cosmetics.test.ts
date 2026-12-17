import { describe, expect, it } from "vitest";
import { cosmeticsFor } from "./cosmetics";
import { summarizeXp } from "./xp";

describe("cosmeticsFor", () => {
  const labels = new Map([[6, "Nonogram"], [5, "Slitherlink"]]);
  const unlocked = (views: ReturnType<typeof cosmeticsFor>, kind: string) =>
    views.filter((v) => v.kind === kind && v.unlocked).map((v) => v.id);

  it("unlocks only the defaults for a new player", () => {
    const views = cosmeticsFor(summarizeXp([], []), [], labels);
    expect(unlocked(views, "theme")).toEqual(["classic"]);
    expect(unlocked(views, "line")).toEqual(["classic"]);
    expect(unlocked(views, "frame")).toEqual(["none"]);
    expect(unlocked(views, "title")).toEqual(["none"]);
  });

  it("unlocks by level, mastery and GIANT solves, with per-type titles", () => {
    // 60 GIANT super-hard nonograms: 60 * 360 XP, nonogram mastery well past 10.
    const solved = Array.from({ length: 60 }, () => ({ typeId: 6, difficulty: 5, size: "GIANT" as const }));
    const summary = summarizeXp(solved, []);
    const views = cosmeticsFor(summary, solved, labels);
    expect(summary.level).toBeGreaterThanOrEqual(12);
    expect(unlocked(views, "theme")).toEqual(expect.arrayContaining(["classic", "graphite", "midnight", "blueprint", "mono"]));
    expect(unlocked(views, "line")).toContain("gold");
    expect(unlocked(views, "title")).toEqual(expect.arrayContaining(["giant-slayer", "type-6-specialist", "type-6-master"]));
    expect(unlocked(views, "title")).not.toContain("polymath");
    expect(views.find((v) => v.id === "mono")!.requirement).toBe("Nonogram mastery 8");
    expect(views.find((v) => v.id === "type-6-master")!.name).toBe("Nonogram Master");
  });

  it("unlocks campaign cosmetics only from books finished in focus", () => {
    const summary = summarizeXp([], []);
    const one = cosmeticsFor(summary, [], labels, [{ publisherId: 3, giant: false }]);
    expect(unlocked(one, "theme")).toEqual(["classic", "nikoli"]);
    expect(unlocked(one, "line")).toEqual(["classic", "bookmark"]);
    const five = cosmeticsFor(summary, [], labels, [
      { publisherId: 1, giant: false },
      { publisherId: 1, giant: false },
      { publisherId: 3, giant: true },
      { publisherId: null, giant: false },
      { publisherId: 2, giant: false },
    ]);
    expect(unlocked(five, "theme")).toEqual(["classic", "nagaoka", "gakken", "nikoli", "library"]);
    expect(unlocked(five, "line")).toEqual(["classic", "bookmark", "laurel", "giant"]);
    expect(one.find((v) => v.id === "nikoli")!.requirement).toBe("Finish a ニコリ focus collection");
    expect(one.find((v) => v.id === "library")!.requirement).toBe("Finish 3 focus collections");
  });
});
