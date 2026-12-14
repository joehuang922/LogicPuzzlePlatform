import { describe, expect, it } from "vitest";
import { parseDifficultyScale } from "./difficultyScale";

describe("parseDifficultyScale", () => {
  it("keeps a left-out value and clears null or empty", () => {
    expect(parseDifficultyScale(undefined)).toEqual({ value: undefined });
    expect(parseDifficultyScale(null)).toEqual({ value: null });
    expect(parseDifficultyScale("")).toEqual({ value: null });
    expect(parseDifficultyScale(0)).toEqual({ value: null });
  });

  it("accepts whole numbers from 3 to 20, as numbers or text", () => {
    expect(parseDifficultyScale(5)).toEqual({ value: 5 });
    expect(parseDifficultyScale(" 10 ")).toEqual({ value: 10 });
    expect(parseDifficultyScale(3)).toEqual({ value: 3 });
    expect(parseDifficultyScale(20)).toEqual({ value: 20 });
  });

  it("rejects anything else", () => {
    for (const bad of [1, 2, 21, -5, 4.5, "five", true, {}]) {
      expect(parseDifficultyScale(bad)).toHaveProperty("error");
    }
  });
});
