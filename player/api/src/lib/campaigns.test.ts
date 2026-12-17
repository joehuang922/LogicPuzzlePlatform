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
