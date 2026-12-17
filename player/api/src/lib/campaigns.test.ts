import { describe, expect, it } from "vitest";
import { isGiantBook } from "./campaigns";

describe("isGiantBook", () => {
  it("is a giant book when at least half the puzzles are BIG or GIANT", () => {
    expect(isGiantBook(["GIANT", "BIG", null, null])).toBe(true);
    expect(isGiantBook(["GIANT", null, null])).toBe(false);
    expect(isGiantBook([null, null])).toBe(false);
    expect(isGiantBook([])).toBe(false);
  });
});

import { campaignRecordsAt, milestonesFor, milestoneXp, projectFinish } from "./campaigns";

describe("milestones", () => {
  const book = { total: 30, bookXp: 2000, startSolved: 0, solved: 0 };

  it("sits at the quarters of the book and pays a share of its XP", () => {
    expect(milestonesFor(book).map((m) => [m.percent, m.count, m.xp])).toEqual([
      [25, 8, 100], [50, 15, 100], [75, 23, 100], [100, 30, 300],
    ]);
  });

  it("pays the milestones reached", () => {
    expect(milestoneXp({ ...book, solved: 7 })).toBe(0);
    expect(milestoneXp({ ...book, solved: 15 })).toBe(200);
    expect(milestoneXp({ ...book, solved: 30 })).toBe(600);
  });

  it("doesn't pay a milestone already passed when the campaign started", () => {
    const late = { ...book, startSolved: 18, solved: 30 };
    expect(milestonesFor(late).map((m) => m.beforeFocus)).toEqual([true, true, false, false]);
    expect(milestoneXp(late)).toBe(400);
  });

  it("pays nothing for an empty book", () => {
    expect(milestoneXp({ total: 0, bookXp: 0, startSolved: 0, solved: 0 })).toBe(0);
  });

  it("counts the solves before a cut", () => {
    const b = { total: 4, bookXp: 100, startSolved: 0, firstFinishes: ["2026-12-01 09:00:00", "2026-12-02 09:00:00"] };
    expect(campaignRecordsAt([b], "2026-12-02 00:00:00")[0].solved).toBe(1);
    expect(campaignRecordsAt([b], null)[0].solved).toBe(2);
  });
});

describe("projectFinish", () => {
  const day = 86_400_000;
  const start = Date.parse("2026-12-01T00:00:00Z");

  it("extends the pace since the start", () => {
    // 10 solves in 10 days, 20 left: 20 more days.
    expect(projectFinish(start + 10 * day, start, 10, 20)).toBe("2026-12-31");
  });

  it("waits for a few days and solves before guessing", () => {
    expect(projectFinish(start + 2 * day, start, 5, 20)).toBeNull();
    expect(projectFinish(start + 10 * day, start, 1, 20)).toBeNull();
    expect(projectFinish(start + 10 * day, start, 10, 0)).toBeNull();
  });

  it("gives up beyond three years", () => {
    expect(projectFinish(start + 100 * day, start, 2, 100)).toBeNull();
  });
});

import { finishedCampaignsAt } from "./campaigns";

describe("finishedCampaignsAt", () => {
  const book = (over: Partial<Parameters<typeof finishedCampaignsAt>[0][number]>) => ({
    total: 2,
    bookXp: 100,
    startSolved: 0,
    firstFinishes: ["2026-12-01 10:00:00", "2026-12-02 10:00:00"],
    publisherId: 3,
    giant: true,
    inFocus: true,
    ...over,
  });

  it("counts a book finished while in focus, once its last puzzle is in", () => {
    expect(finishedCampaignsAt([book({})], null)).toEqual([{ publisherId: 3, giant: true }]);
    expect(finishedCampaignsAt([book({})], "2026-12-02 10:00:00")).toEqual([]);
    expect(finishedCampaignsAt([book({})], "2026-12-02 10:00:01")).toHaveLength(1);
  });

  it("skips paused and unfinished books", () => {
    expect(finishedCampaignsAt([book({ inFocus: false })], null)).toEqual([]);
    expect(finishedCampaignsAt([book({ total: 3 })], null)).toEqual([]);
    expect(finishedCampaignsAt([book({ total: 0, firstFinishes: [] })], null)).toEqual([]);
  });
});
