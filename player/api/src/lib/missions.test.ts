import { describe, expect, it } from "vitest";
import { assignedPuzzleProgress, evaluateMission, FOCUS_SLOT, generateMissions, OpenPuzzle, periodWindow, rerollMission, sampleTypesByOpenCount, toSqlDateTime, WindowSolve } from "./missions";
import { NONOGRAM } from "./sizeTag";
import { sizeTag } from "./sizeTag";

const win = (w: ReturnType<typeof periodWindow>) => [w.periodStart, toSqlDateTime(w.startUtc), toSqlDateTime(w.endUtc)];

describe("periodWindow", () => {
  // Friday 04:00 in Taipei, still Thursday in UTC.
  const now = Date.parse("2026-11-26T20:00:00Z");

  it("uses the player's local day, Monday week and calendar month", () => {
    expect(win(periodWindow("day", now, "Asia/Taipei"))).toEqual(["2026-11-27", "2026-11-26 16:00:00", "2026-11-27 16:00:00"]);
    expect(win(periodWindow("week", now, "Asia/Taipei"))).toEqual(["2026-11-23", "2026-11-22 16:00:00", "2026-11-29 16:00:00"]);
    expect(win(periodWindow("month", now, "Asia/Taipei"))).toEqual(["2026-11-01", "2026-10-31 16:00:00", "2026-11-30 16:00:00"]);
    expect(win(periodWindow("day", now, "UTC"))).toEqual(["2026-11-26", "2026-11-26 00:00:00", "2026-11-27 00:00:00"]);
  });

  it("puts Sunday in the week that started the Monday before", () => {
    expect(periodWindow("week", Date.parse("2026-11-29T12:00:00Z"), "UTC").periodStart).toBe("2026-11-23");
  });

  it("follows a DST change inside the period", () => {
    const w = periodWindow("month", Date.parse("2026-03-15T12:00:00Z"), "America/New_York");
    expect(win(w)).toEqual(["2026-03-01", "2026-03-01 05:00:00", "2026-04-01 04:00:00"]);
  });
});

describe("sizeTag", () => {
  it("matches the web and Android size pills", () => {
    const t = (puzzleType: number, width: number | null, height: number | null, subboards: number | null = null, hintRows: number | null = null) =>
      sizeTag({ puzzleType, width, height, subboards, hintRows });
    expect(t(1, 16, 16)).toBe("BIG");
    expect(t(1, null, null, null, 25)).toBe("GIANT");
    expect(t(2, null, null, 20)).toBe("GIANT");
    expect(t(12, 42, 32)).toBe("GIANT");
    expect(t(6, 60, 50)).toBe("BIG");
    expect(t(6, 50, 99)).toBe("BIG");
    expect(t(6, 60, 90)).toBe("GIANT");
    expect(t(44, 240, 120)).toBe("GIANT");
    expect(t(5, 40, 30)).toBe("BIG");
    expect(t(5, 50, 40)).toBe("GIANT");
    expect(t(5, 10, 10)).toBeNull();
  });
});

describe("generateMissions", () => {
  let n = 0;
  const P = (typeId: number, difficulty: number, size: OpenPuzzle["size"] = null, incubating = false): OpenPuzzle =>
    ({ id: `q${n++}`, typeId, difficulty, size, incubating });
  const open = [
    P(1, 2), P(1, 4), P(3, 1), P(4, 5), P(5, 1, null, true),
    P(7, 2, "BIG"), P(8, 2, "BIG"), P(9, 2, "BIG"), P(10, 2, "BIG"),
    P(6, 3, "GIANT"), P(6, 3, "GIANT"), P(11, 3, "GIANT"),
  ];
  const repeat = (f: () => void) => { for (let i = 0; i < 50; i++) f(); };

  it("day: three distinct non-incubating types and one Hard+", () => repeat(() => {
    const d = generateMissions("day", open);
    expect(d.map((m) => [m.kind, m.target])).toEqual([["solve_type", 1], ["solve_type", 1], ["solve_type", 1], ["solve_hard", 1]]);
    const types = d.slice(0, 3).map((m) => m.params.typeId);
    expect(new Set(types).size).toBe(3);
    expect(types).not.toContain(5);
  }));

  it("week: 20 any and 10 Hard+ capped at what's open, three distinct BIG", () => repeat(() => {
    const w = generateMissions("week", open);
    expect(w.map((m) => [m.slot, m.kind, m.target])).toEqual([
      [0, "solve_count", 12], [1, "solve_hard", 2],
      [2, "solve_assigned", 1], [3, "solve_assigned", 1], [4, "solve_assigned", 1],
    ]);
    const big = w.slice(2);
    expect(new Set(big.map((m) => m.params.questionId)).size).toBe(3);
    expect(big.every((m) => m.params.size === "BIG")).toBe(true);
  }));

  it("month: a GIANT nonogram and another GIANT", () => repeat(() => {
    const ids = generateMissions("month", open).map((m) => m.params.questionId);
    expect(["q9", "q10"]).toContain(ids[0]);
    expect(ids[1]).toBe("q11");
  }));

  it("month: a BIG nonogram when no GIANT one is left", () => {
    const o = [P(6, 3, "BIG"), P(11, 3, "GIANT"), P(6, 3, null)];
    expect(generateMissions("month", o).map((m) => [m.params.questionId, m.params.size])).toEqual([[o[0].id, "BIG"], [o[1].id, "GIANT"]]);
  });

  it("month: never two puzzles of one type", () => {
    const o = [P(6, 3, "GIANT"), P(6, 3, "GIANT")];
    expect(generateMissions("month", o)).toHaveLength(1);
    const g = [P(11, 3, "GIANT"), P(11, 3, "GIANT"), P(12, 3, "GIANT")];
    repeat(() => {
      const types = generateMissions("month", g).map((m) => g.find((p) => p.id === m.params.questionId)!.typeId);
      expect(types.sort()).toEqual([11, 12]);
    });
  });

  it("week: the three BIG puzzles are of three types", () => repeat(() => {
    const o = [P(7, 2, "BIG"), P(7, 2, "BIG"), P(7, 2, "BIG"), P(8, 2, "BIG"), P(8, 2, "BIG"), P(9, 2, "BIG")];
    const types = generateMissions("week", o)
      .filter((m) => m.kind === "solve_assigned")
      .map((m) => o.find((p) => p.id === m.params.questionId)!.typeId);
    expect(types.sort()).toEqual([7, 8, 9]);
  }));

  it("nothing open, no missions", () => {
    expect(generateMissions("week", [])).toEqual([]);
  });
});

describe("sampleTypesByOpenCount", () => {
  const open = (typeId: number, n: number, incubating = false): OpenPuzzle[] =>
    Array.from({ length: n }, (_, i) => ({ id: `${typeId}-${i}`, typeId, incubating, difficulty: 1, size: null }));

  it("draws a type with odds proportional to its open puzzles", () => {
    const pool = [...open(1, 90), ...open(2, 10)];
    let seed = 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let ones = 0;
    for (let i = 0; i < 2000; i++) if (sampleTypesByOpenCount(rng, pool, 1)[0] === 1) ones++;
    expect(ones / 2000).toBeGreaterThan(0.85);
    expect(ones / 2000).toBeLessThan(0.95);
  });

  it("draws distinct types, skipping incubating and excluded ones", () => {
    const pool = [...open(1, 5), ...open(2, 1), ...open(3, 3, true), ...open(4, 2)];
    expect(sampleTypesByOpenCount(Math.random, pool, 5).sort()).toEqual([1, 2, 4]);
    expect(sampleTypesByOpenCount(Math.random, pool, 5, [1, 4])).toEqual([2]);
    expect(sampleTypesByOpenCount(() => 0.999, pool, 1)).toEqual([4]);
    expect(sampleTypesByOpenCount(() => 0, pool, 1)).toEqual([1]);
  });
});

describe("evaluateMission", () => {
  const solves: WindowSolve[] = [
    { question: "a", typeId: 1, difficulty: 4, finishedAt: "2026-11-26 10:00:00" },
    { question: "b", typeId: 2, difficulty: 1, finishedAt: "2026-11-26 09:00:00" },
    { question: "c", typeId: 1, difficulty: 5, finishedAt: "2026-11-26 11:00:00" },
  ];

  it("completes at the finish time of the solve that reached the target", () => {
    expect(evaluateMission({ kind: "solve_count", params: {}, target: 2 }, solves)).toEqual({ progress: 2, completedAt: "2026-11-26 10:00:00" });
    expect(evaluateMission({ kind: "solve_hard", params: { minDifficulty: 4 }, target: 2 }, solves)).toEqual({ progress: 2, completedAt: "2026-11-26 11:00:00" });
    expect(evaluateMission({ kind: "solve_assigned", params: { questionId: "a" }, target: 1 }, solves)).toEqual({ progress: 1, completedAt: "2026-11-26 10:00:00" });
  });

  it("stays open below the target", () => {
    expect(evaluateMission({ kind: "solve_type", params: { typeId: 1 }, target: 3 }, solves)).toEqual({ progress: 2, completedAt: null });
    expect(evaluateMission({ kind: "solve_assigned", params: { questionId: "z" }, target: 1 }, solves)).toEqual({ progress: 0, completedAt: null });
    expect(evaluateMission({ kind: "solve_count", params: {}, target: 20 }, solves)).toEqual({ progress: 3, completedAt: null });
  });
});

describe("assignedPuzzleProgress", () => {
  const latest = new Map([["q1", 0.42], ["q2", 1.3]]);

  it("reports the latest snapshot's progress on an open assigned puzzle", () => {
    expect(assignedPuzzleProgress("solve_assigned", "q1", false, latest)).toBe(0.42);
    expect(assignedPuzzleProgress("solve_assigned", "q2", false, latest)).toBe(1);
    expect(assignedPuzzleProgress("solve_assigned", "q3", false, latest)).toBe(0);
  });

  it("is full once completed, and null for counted missions", () => {
    expect(assignedPuzzleProgress("solve_assigned", "q1", true, latest)).toBe(1);
    expect(assignedPuzzleProgress("solve_count", undefined, false, latest)).toBeNull();
  });
});

describe("rerollMission", () => {
  const P = (id: string, typeId: number, size: OpenPuzzle["size"] = null, incubating = false): OpenPuzzle =>
    ({ id, typeId, difficulty: 3, size, incubating });
  const repeat = (f: () => void) => { for (let i = 0; i < 50; i++) f(); };

  it("swaps a type for one not already a mission, solved, or incubating", () => repeat(() => {
    const open = [P("a", 1), P("b", 2), P("c", 3), P("d", 4), P("e", 5, null, true)];
    const siblings = [{ kind: "solve_type" as const, params: { typeId: 2 } }];
    const p = rerollMission({ kind: "solve_type", params: { typeId: 1 } }, siblings, open, { solvedTypeIds: new Set([3]) });
    expect(p).toEqual({ typeId: 4, refreshed: true });
  }));

  it("swaps an assigned puzzle for another of its size, nonogram for nonogram", () => repeat(() => {
    const open = [P("cur", NONOGRAM, "GIANT"), P("n2", NONOGRAM, "GIANT"), P("g", 7, "GIANT"), P("b", NONOGRAM, "BIG")];
    const p = rerollMission({ kind: "solve_assigned", params: { questionId: "cur", size: "GIANT" } }, [], open, { currentTypeId: NONOGRAM });
    expect(p).toEqual({ questionId: "n2", size: "GIANT", refreshed: true });
  }));

  it("falls back to any type of the size, never a puzzle already assigned", () => repeat(() => {
    const open = [P("cur", NONOGRAM, "GIANT"), P("g1", 8, "GIANT"), P("g2", 7, "GIANT")];
    const siblings = [{ kind: "solve_assigned" as const, params: { questionId: "g1", size: "GIANT" as const } }];
    const p = rerollMission({ kind: "solve_assigned", params: { questionId: "cur", size: "GIANT" } }, siblings, open, { currentTypeId: NONOGRAM });
    expect(p).toEqual({ questionId: "g2", size: "GIANT", refreshed: true });
  }));

  it("never swaps in a type another assigned puzzle of the period has", () => repeat(() => {
    const open = [P("cur", 7, "BIG"), P("x", 8, "BIG"), P("y", 9, "BIG")];
    const p = rerollMission({ kind: "solve_assigned", params: { questionId: "cur", size: "BIG" } }, [], open, {
      currentTypeId: 7,
      siblingTypeIds: new Set([8]),
    });
    expect(p).toEqual({ questionId: "y", size: "BIG", refreshed: true });
  }));

  it("returns null when nothing is left, and for counted missions", () => {
    expect(rerollMission({ kind: "solve_type", params: { typeId: 1 } }, [], [P("a", 1)])).toBeNull();
    expect(rerollMission({ kind: "solve_count", params: {} }, [], [P("a", 1)])).toBeNull();
  });
});

describe("focus collection", () => {
  let n = 0;
  const P = (typeId: number, difficulty: number, size: OpenPuzzle["size"], collection: number | null, started = false): OpenPuzzle =>
    ({ id: `f${n++}`, typeId, difficulty, size, incubating: false, collection, started });
  const repeat = (f: () => void) => { for (let i = 0; i < 50; i++) f(); };
  const BOOK = 7;
  const elsewhere = [
    P(1, 2, null, null), P(2, 4, null, 3), P(3, 1, null, 3), P(4, 5, null, null),
    P(20, 2, "BIG", null), P(21, 2, "BIG", null), P(22, 2, "BIG", null),
    P(NONOGRAM, 3, "GIANT", null), P(30, 3, "GIANT", null),
  ];
  const byId = (ps: OpenPuzzle[]) => new Map(ps.map((p) => [p.id, p]));

  describe("a normal book", () => {
    const book = [P(10, 2, null, BOOK), P(11, 4, null, BOOK), P(12, 1, null, BOOK), P(10, 5, null, BOOK), P(13, 2, "BIG", BOOK)];
    const open = [...elsewhere, ...book];
    const focus = { collectionId: BOOK, giant: false };

    const split = (ms: ReturnType<typeof generateMissions>) => ({
      normal: ms.filter((m) => m.slot < FOCUS_SLOT),
      extra: ms.filter((m) => m.slot >= FOCUS_SLOT),
    });

    it("keeps the whole normal set, untagged, and tags every extra", () => repeat(() => {
      for (const [period, kinds] of [
        ["day", ["solve_type", "solve_type", "solve_type", "solve_hard"]],
        ["week", ["solve_count", "solve_hard", "solve_assigned", "solve_assigned", "solve_assigned"]],
        ["month", ["solve_assigned", "solve_assigned"]],
      ] as const) {
        const { normal, extra } = split(generateMissions(period, open, Math.random, focus));
        expect(normal.map((m) => m.kind)).toEqual(kinds);
        expect(normal.every((m) => m.params.collectionId === undefined)).toBe(true);
        expect(extra.every((m) => m.params.collectionId === BOOK)).toBe(true);
      }
    }));

    it("day: adds two of the book's types, not ones the normal set asks for", () => repeat(() => {
      const { normal, extra } = split(generateMissions("day", open, Math.random, focus));
      expect(extra.map((m) => [m.slot, m.kind, m.target])).toEqual([[FOCUS_SLOT, "solve_type", 1], [FOCUS_SLOT + 1, "solve_type", 1]]);
      const types = extra.map((m) => m.params.typeId!);
      // 13 only has a BIG puzzle: not for a day.
      expect(types.every((t) => [10, 11, 12].includes(t))).toBe(true);
      expect(new Set(types).size).toBe(2);
      const free = [10, 11, 12].filter((t) => !normal.some((m) => m.params.typeId === t));
      expect(types.filter((t) => free.includes(t))).toHaveLength(Math.min(2, free.length));
    }));

    it("day: a one-type book adds one mission, even of a type the normal set has", () => repeat(() => {
      const only = [P(10, 1, null, BOOK), P(10, 1, null, BOOK)];
      const { normal, extra } = split(generateMissions("day", only, Math.random, focus));
      expect(normal.map((m) => m.params)).toEqual([{ typeId: 10 }]);
      expect(extra.map((m) => m.params)).toEqual([{ typeId: 10, collectionId: BOOK }]);
    }));

    it("week and month: a count, and a puzzle the normal set doesn't assign", () => repeat(() => {
      const bigs = [...open, P(14, 2, "BIG", BOOK), P(15, 2, "BIG", BOOK), P(16, 2, "BIG", BOOK), P(17, 2, "GIANT", BOOK), P(18, 2, "GIANT", BOOK), P(19, 2, "GIANT", BOOK)];
      const w = split(generateMissions("week", bigs, Math.random, focus));
      expect(w.extra.map((m) => [m.kind, m.target, m.params.size])).toEqual([["solve_count", 5, undefined], ["solve_assigned", 1, "BIG"]]);
      const m = split(generateMissions("month", bigs, Math.random, focus));
      expect(m.extra.map((x) => [x.kind, x.params.size])).toEqual([["solve_assigned", "GIANT"]]);
      for (const s of [w, m]) {
        const ids = [...s.normal, ...s.extra].map((x) => x.params.questionId).filter(Boolean);
        expect(new Set(ids).size).toBe(ids.length);
      }
    }));

    it("adds nothing when the book has no open puzzle", () => {
      for (const period of ["day", "week", "month"] as const) {
        expect(split(generateMissions(period, elsewhere, Math.random, focus)).extra).toEqual([]);
      }
    });
  });

  describe("a giant book", () => {
    const book = [P(40, 3, "GIANT", BOOK), P(41, 3, "GIANT", BOOK), P(42, 3, "BIG", BOOK), P(43, 3, null, BOOK)];
    const open = [...elsewhere, ...book];
    const focus = { collectionId: BOOK, giant: true };
    const bookIds = new Set(book.map((p) => p.id));

    it("asks for one puzzle of the book a week and nothing else", () => repeat(() => {
      const all = [...generateMissions("day", open, Math.random, focus), ...generateMissions("week", open, Math.random, focus), ...generateMissions("month", open, Math.random, focus)];
      const fromBook = all.filter((m) => m.params.collectionId === BOOK);
      expect(fromBook).toHaveLength(1);
      expect(fromBook[0].kind).toBe("solve_assigned");
      expect(bookIds.has(fromBook[0].params.questionId!)).toBe(true);
      // No other slot hands out one of the book's puzzles or its types.
      const others = all.filter((m) => m.params.collectionId === undefined);
      expect(others.some((m) => bookIds.has(m.params.questionId ?? ""))).toBe(false);
      expect(others.some((m) => [40, 41, 42, 43].includes(m.params.typeId ?? 0))).toBe(false);
    }));

    it("keeps the three weekly BIG slots and adds the book's puzzle", () => repeat(() => {
      const assigned = generateMissions("week", open, Math.random, focus).filter((m) => m.kind === "solve_assigned");
      expect(assigned.map((m) => m.params.collectionId)).toEqual([undefined, undefined, undefined, BOOK]);
      const ps = byId(open);
      expect(new Set(assigned.map((m) => ps.get(m.params.questionId!)!.typeId)).size).toBe(4);
    }));

    it("carries over a puzzle already started", () => repeat(() => {
      const started = [...elsewhere, P(40, 3, "GIANT", BOOK), P(41, 3, "GIANT", BOOK, true), P(42, 3, "BIG", BOOK)];
      const w = generateMissions("week", started, Math.random, focus);
      const mine = w.find((m) => m.params.collectionId === BOOK)!;
      expect(byId(started).get(mine.params.questionId!)!.started).toBe(true);
    }));
  });

  it("day: never asks for a type with only BIG/GIANT puzzles left, refreshes included", () => repeat(() => {
    const focus = { collectionId: BOOK, giant: false };
    const open = [P(10, 1, null, BOOK), P(11, 1, null, BOOK), P(11, 1, "BIG", BOOK), P(12, 1, "BIG", BOOK), P(13, 1, "GIANT", BOOK)];
    const types = generateMissions("day", open, Math.random, focus).filter((m) => m.kind === "solve_type").map((m) => m.params.typeId);
    expect(types.length).toBeGreaterThan(0);
    expect(types.every((t) => t === 10 || t === 11)).toBe(true);
    const daily = { kind: "solve_type" as const, params: { typeId: 10, collectionId: BOOK } };
    expect(rerollMission(daily, [], open)?.typeId).toBe(11);
    expect(rerollMission(daily, [], open.filter((p) => p.typeId !== 11))).toBeNull();
  }));

  it("a normal book with only BIG/GIANT puzzles left asks for one a week", () => repeat(() => {
    const focus = { collectionId: BOOK, giant: false };
    const open = [...elsewhere, P(40, 3, "BIG", BOOK), P(41, 3, "BIG", BOOK), P(42, 3, "GIANT", BOOK)];
    const extra = (period: "day" | "week" | "month") =>
      generateMissions(period, open, Math.random, focus).filter((m) => m.slot >= FOCUS_SLOT);
    expect(extra("day")).toEqual([]);
    expect(extra("week").map((m) => [m.kind, m.target])).toEqual([["solve_assigned", 1]]);
    expect(extra("month")).toEqual([]);
  }));

  it("without a focus, draws as before", () => repeat(() => {
    const d = generateMissions("week", elsewhere);
    expect(d.every((m) => m.params.collectionId === undefined)).toBe(true);
    expect(d.filter((m) => m.kind === "solve_assigned")).toHaveLength(3);
  }));

  it("counts only the book's solves for a focus mission", () => {
    const solves: WindowSolve[] = [
      { question: "a", typeId: 10, difficulty: 4, finishedAt: "2026-12-01 10:00:00", collection: BOOK },
      { question: "b", typeId: 10, difficulty: 4, finishedAt: "2026-12-01 09:00:00", collection: 3 },
    ];
    expect(evaluateMission({ kind: "solve_type", params: { typeId: 10, collectionId: BOOK }, target: 2 }, solves)).toEqual({ progress: 1, completedAt: null });
    expect(evaluateMission({ kind: "solve_type", params: { typeId: 10 }, target: 2 }, solves)).toEqual({ progress: 2, completedAt: "2026-12-01 10:00:00" });
  });

  it("refreshes a focus mission within the book", () => repeat(() => {
    const open = [P(10, 1, null, BOOK), P(11, 1, null, BOOK), P(12, 1, null, 3), P(13, 1, "GIANT", BOOK)];
    expect(rerollMission({ kind: "solve_type", params: { typeId: 10, collectionId: BOOK } }, [], open)).toMatchObject({ collectionId: BOOK, refreshed: true });
    expect([11, 13]).toContain(rerollMission({ kind: "solve_type", params: { typeId: 10, collectionId: BOOK } }, [], open)!.typeId);
    const p = rerollMission({ kind: "solve_assigned", params: { questionId: open[3].id, collectionId: BOOK } }, [], open)!;
    expect([open[0].id, open[1].id]).toContain(p.questionId);
    expect(p.collectionId).toBe(BOOK);
  }));
});
