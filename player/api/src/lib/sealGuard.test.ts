import { describe, expect, it } from "vitest";
import { SEAL_BLOCKING_STATUSES, sealBlockedMessage } from "./sealGuard";

describe("sealBlockedMessage", () => {
  it("allows a seal with no blockers", () => {
    expect(sealBlockedMessage([])).toBeNull();
  });

  it("names one blocker with its reason", () => {
    const msg = sealBlockedMessage([{ id: "q1", title: "No. 12", validationStatus: "none" }]);
    expect(msg).toContain("1 puzzle in this collection needs review");
    expect(msg).toContain("No. 12 (no solution)");
  });

  it("falls back to the id for an untitled puzzle", () => {
    const msg = sealBlockedMessage([{ id: "abc-123", title: "  ", validationStatus: "multiple" }]);
    expect(msg).toContain("abc-123 (several solutions)");
  });

  it("lists five and counts the rest", () => {
    const blockers = Array.from({ length: 7 }, (_, i) => ({
      id: `q${i}`,
      title: `No. ${i}`,
      validationStatus: "unknown",
    }));
    const msg = sealBlockedMessage(blockers)!;
    expect(msg).toContain("7 puzzles in this collection need review");
    expect(msg).toContain("No. 4 (solver timed out)");
    expect(msg).not.toContain("No. 5");
    expect(msg).toContain("and 2 more");
  });

  it("blocks on the editorial-concern statuses, not on unchecked types", () => {
    expect([...SEAL_BLOCKING_STATUSES].sort()).toEqual(["multiple", "none", "unknown"]);
  });
});
