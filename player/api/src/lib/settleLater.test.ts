import { describe, expect, it, vi } from "vitest";
import { SETTLE_BUDGET_MS, settleInBackground, settlePayload } from "./settleLater";

describe("settleInBackground", () => {
  it("asks the backfill to retry just this puzzle with the largest budget", async () => {
    const invoke = vi.fn().mockResolvedValue(undefined);
    expect(await settleInBackground("abc", "BackfillFn", invoke)).toBe(true);
    expect(invoke).toHaveBeenCalledWith("BackfillFn", { ids: ["abc"], retryUnknown: true, budgetMs: SETTLE_BUDGET_MS });
    expect(settlePayload("abc").budgetMs).toBe(300_000);
  });

  it("does nothing without a configured function (local runs)", async () => {
    const invoke = vi.fn();
    expect(await settleInBackground("abc", undefined, invoke)).toBe(false);
    expect(invoke).not.toHaveBeenCalled();
  });

  it("never fails the save when the invoke fails", async () => {
    const invoke = vi.fn().mockRejectedValue(new Error("throttled"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await settleInBackground("abc", "BackfillFn", invoke)).toBe(false);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });
});
