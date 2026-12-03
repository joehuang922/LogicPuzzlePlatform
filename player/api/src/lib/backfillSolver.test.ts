import { beforeEach, describe, expect, it, vi } from "vitest";

const { executeStatement } = vi.hoisted(() => ({ executeStatement: vi.fn() }));
vi.mock("./db", () => ({ executeStatement }));
vi.mock("@puzzle/solver", () => ({
  registeredPuzzleTypes: () => [17],
  gate: () => ({ verdict: "unique", solution: { edges: { h: [[1]], v: [] } } }),
}));

import { backfillSolver } from "./backfillSolver";

const CANON = '{"cells": [[1, 1]]}';

/** Route the three statements the backfill issues: list, read canon, update. */
function db(updated: number) {
  executeStatement.mockImplementation(async (sql: string) => {
    if (sql.includes("SELECT id, puzzle_type")) return { records: [{ id: "p1", puzzle_type: 17, created_at: "2026-12-01 00:00:00.000000" }], numberOfRecordsUpdated: 0 };
    if (sql.includes("SELECT canon_repr")) return { records: [{ canon_repr: CANON, validation_status: "unknown" }], numberOfRecordsUpdated: 0 };
    if (sql.includes("UPDATE")) return { records: [], numberOfRecordsUpdated: updated };
    throw new Error(`unexpected SQL: ${sql}`);
  });
}

const base = { commit: true, type: null, onlyMissing: true, retryUnknown: true };

describe("backfillSolver", () => {
  beforeEach(() => {
    executeStatement.mockReset();
  });

  it("restricts the sweep to the given ids", async () => {
    db(1);
    await backfillSolver({ ...base, ids: ["p1", "p2"] });
    const [sql, params] = executeStatement.mock.calls[0];
    expect(sql).toContain("id IN (:id0, :id1)");
    expect(params).toEqual([
      { name: "id0", value: { stringValue: "p1" } },
      { name: "id1", value: { stringValue: "p2" } },
    ]);
  });

  it("writes only if the row still holds the canon and verdict it read", async () => {
    db(1);
    const summary = await backfillSolver({ ...base, ids: ["p1"] });
    const [sql, params] = executeStatement.mock.calls.find(([q]) => String(q).includes("UPDATE"))!;
    expect(sql).toContain("canon_repr = CAST(:canon AS JSON)");
    expect(sql).toContain("validation_status <=> :readStatus");
    expect(params).toContainEqual({ name: "canon", value: { stringValue: CANON } });
    expect(params).toContainEqual({ name: "readStatus", value: { stringValue: "unknown" } });
    expect(summary.written).toBe(1);
  });

  it("does not count a write the guard skipped (edited while solving)", async () => {
    db(0);
    const lines: string[] = [];
    const summary = await backfillSolver({ ...base, ids: ["p1"], log: (l) => lines.push(l) });
    expect(summary.processed).toBe(1);
    expect(summary.written).toBe(0);
    expect(lines.some((l) => l.includes("changed while it was being solved"))).toBe(true);
  });

  it("does nothing for an empty id list", async () => {
    db(1);
    const summary = await backfillSolver({ ...base, ids: [] });
    expect(summary.candidates).toBe(0);
    expect(executeStatement).not.toHaveBeenCalled();
  });
});
