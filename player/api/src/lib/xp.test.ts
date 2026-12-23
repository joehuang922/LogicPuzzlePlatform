import { describe, expect, it } from "vitest";
import { levelCost, levelFor, solveGain, solvesInWindow, solveXp, summarizeXp } from "./xp";

describe("solveXp", () => {
  it("scales by difficulty and size", () => {
    expect(solveXp(1, null)).toBe(10);
    expect(solveXp(4, null)).toBe(40);
    expect(solveXp(4, "BIG")).toBe(120);
    expect(solveXp(5, "GIANT")).toBe(360);
  });
});

describe("levelFor", () => {
  it("starts at level 1 and costs round(scale * n^1.5) per level", () => {
    expect(levelCost(1, 100)).toBe(100);
    expect(levelCost(4, 100)).toBe(800);
    expect(levelFor(0, 100)).toEqual({ level: 1, levelStartXp: 0, nextLevelXp: 100 });
    expect(levelFor(99, 100).level).toBe(1);
    expect(levelFor(100, 100)).toEqual({ level: 2, levelStartXp: 100, nextLevelXp: 383 });
    expect(levelFor(383, 100).level).toBe(3);
  });
});

describe("summarizeXp", () => {
  it("adds solve XP per type, mission XP and full-set bonuses", () => {
    const s = summarizeXp(
      [
        { typeId: 6, difficulty: 3, size: "BIG" },
        { typeId: 6, difficulty: 1, size: null },
        { typeId: 2, difficulty: 4, size: null },
      ],
      [
        { period: "day", periodStart: "2026-11-27", completed: true },
        { period: "day", periodStart: "2026-11-27", completed: true },
        { period: "day", periodStart: "2026-11-28", completed: true },
        { period: "day", periodStart: "2026-11-28", completed: false },
        { period: "week", periodStart: "2026-11-23", completed: true },
      ]
    );
    expect(s.fromSolves).toBe(75 + 10 + 40);
    expect(s.fromMissions).toBe(3 * 25 + 100);
    expect(s.fromSetBonuses).toBe(50 + 150);
    expect(s.total).toBe(125 + 175 + 200);
    expect(s.level).toBe(3);
    expect(s.mastery.map((m) => [m.typeId, m.xp, m.solved, m.level])).toEqual([
      [6, 85, 2, 2],
      [2, 40, 1, 1],
    ]);
  });

  it("is level 1 with nothing done", () => {
    expect(summarizeXp([], [])).toMatchObject({ total: 0, level: 1, mastery: [] });
  });
});

describe("solvesInWindow", () => {
  it("keeps each question's first finish inside the window", () => {
    const f = (question: string, finishedAt: string) => ({ question, typeId: 1, difficulty: 3, finishedAt });
    const got = solvesInWindow(
      [f("a", "2026-11-01 10:00:00"), f("a", "2026-11-02 09:00:00"), f("a", "2026-11-02 08:00:00"), f("b", "2026-11-03 00:00:00")],
      "2026-11-02 00:00:00",
      "2026-11-03 00:00:00"
    );
    expect(got).toEqual([f("a", "2026-11-02 08:00:00")]);
  });
});

describe("set bonus with focus extras", () => {
  const day = (completed: boolean, extra = false) => ({ period: "day" as const, periodStart: "2026-12-01", completed, extra });

  it("needs only the normal missions; a completed extra pays its own XP", () => {
    expect(summarizeXp([], [day(true), day(false, true)])).toMatchObject({ fromMissions: 25, fromSetBonuses: 50 });
    expect(summarizeXp([], [day(false), day(true, true)])).toMatchObject({ fromMissions: 25, fromSetBonuses: 0 });
  });
});

describe("solveGain", () => {
  const labels = new Map([[6, "Nurikabe"], [2, "Sudoku"]]);
  const at = (t: string) => `2026-12-01 ${t}`;

  it("reports the solve's XP, the type's mastery and a level-up with its unlocks", () => {
    const g = solveGain(
      [
        { typeId: 6, difficulty: 3, size: null, firstFinishedAt: at("09:00:00") }, // 25
        { typeId: 6, difficulty: 5, size: null, firstFinishedAt: at("10:00:00") }, // 60, the new solve
      ],
      [
        { period: "day", periodStart: "2026-12-01", completedAt: at("10:00:00") }, // completed by it
        { period: "day", periodStart: "2026-12-01", completedAt: null },
      ],
      at("10:00:00"),
      6,
      labels
    );
    expect(g).toMatchObject({ earned: 85, fromSolves: 60, fromMissions: 25, total: 110 });
    expect(g).toMatchObject({ level: 2, previousLevel: 1, levelStartXp: 100, nextLevelXp: 383 });
    expect(g.type).toMatchObject({ typeId: 6, label: "Nurikabe", xp: 85, earned: 60, level: 2, previousLevel: 1 });
    expect(g.type.nextLevelXp).toBe(50 + 141);
    expect(g.unlocked.map((c) => `${c.kind}/${c.id}`)).toEqual(["line/pencil", "title/novice"]);
  });

  it("reports the focus milestone a solve reached apart from missions", () => {
    // A 4-puzzle book worth 1000 XP: 25% pays 50, 50% pays 50.
    const book = { total: 4, bookXp: 1000, startSolved: 0, firstFinishes: [at("09:00:00"), at("10:00:00")] };
    const g = solveGain(
      [
        { typeId: 6, difficulty: 3, size: null, firstFinishedAt: at("09:00:00") },
        { typeId: 6, difficulty: 3, size: null, firstFinishedAt: at("10:00:00") }, // the new solve
      ],
      [],
      at("10:00:00"),
      6,
      labels,
      [book]
    );
    expect(g).toMatchObject({ earned: 75, fromSolves: 25, fromMissions: 0, fromCampaigns: 50, total: 150 });
  });

  it("reports campaign cosmetics the solve that finished a focus book unlocked", () => {
    const book = {
      total: 2, bookXp: 50, startSolved: 0, firstFinishes: [at("09:00:00"), at("10:00:00")],
      publisherId: 3, giant: false, inFocus: true,
    };
    const g = solveGain(
      [
        { typeId: 6, difficulty: 3, size: null, firstFinishedAt: at("09:00:00") },
        { typeId: 6, difficulty: 3, size: null, firstFinishedAt: at("10:00:00") },
      ],
      [],
      at("10:00:00"),
      6,
      labels,
      [book]
    );
    expect(g.unlocked.map((c) => `${c.kind}/${c.id}`)).toEqual(expect.arrayContaining(["theme/nikoli", "line/bookmark"]));
  });

  it("earns nothing for a replay of a puzzle solved before", () => {
    const g = solveGain(
      [{ typeId: 2, difficulty: 3, size: null, firstFinishedAt: at("08:00:00") }],
      [],
      at("11:00:00"),
      2,
      labels
    );
    expect(g).toMatchObject({ earned: 0, fromSolves: 0, level: 1, previousLevel: 1, unlocked: [] });
    expect(g.type).toMatchObject({ xp: 25, earned: 0, level: 1 });
  });

  it("counts a set bonus completed by the solve", () => {
    const g = solveGain(
      [{ typeId: 2, difficulty: 1, size: null, firstFinishedAt: at("12:00:00") }],
      [
        { period: "day", periodStart: "2026-12-01", completedAt: at("07:00:00") },
        { period: "day", periodStart: "2026-12-01", completedAt: at("12:00:00") },
      ],
      at("12:00:00"),
      2,
      labels
    );
    expect(g).toMatchObject({ earned: 10 + 25 + 50, fromSolves: 10, fromMissions: 75 });
  });
});
