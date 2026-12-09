import { describe, expect, it } from "vitest";
import { boardThemeOf, CosmeticChoice, SAME_THEME } from "./cosmetics";

const choice = (darkTheme: CosmeticChoice["darkTheme"]): CosmeticChoice =>
  ({ theme: "sakura", line: "classic", frame: "none", title: "none", darkTheme });

describe("boardThemeOf", () => {
  it("uses the dark-mode theme only while the device is dark", () => {
    expect(boardThemeOf(choice("midnight"), false)).toBe("sakura");
    expect(boardThemeOf(choice("midnight"), true)).toBe("midnight");
  });

  it("keeps the chosen theme in dark mode when set to same", () => {
    expect(boardThemeOf(choice(SAME_THEME), true)).toBe("sakura");
  });
});
