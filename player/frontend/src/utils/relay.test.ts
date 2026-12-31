import { describe, expect, it } from "vitest";
import { relayLabelNotice } from "./relay";

describe("relayLabelNotice", () => {
  it("is null without labels", () => {
    expect(relayLabelNotice(undefined)).toBeNull();
    expect(relayLabelNotice([])).toBeNull();
  });

  it("lists the labels in board order, 1-based", () => {
    const notice = relayLabelNotice([
      { label: "A", r: 8, c: 0 },
      { label: "B", r: 5, c: 7 },
    ]);
    expect(notice).toContain("B at row 6, column 8; A at row 9, column 1");
  });
});
