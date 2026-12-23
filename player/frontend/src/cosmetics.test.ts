import { describe, expect, it } from "vitest";
import { boardThemeCss, boardThemeOf, CosmeticChoice, PALETTES, SAME_THEME, ThemeId } from "./cosmetics";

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

describe("gap grid sudoku colors", () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  it("themes the outline, signs and both box plates", () => {
    const css = boardThemeCss("midnight", "classic");
    for (const attr of [`stroke="#3a2430"`, `fill="#3a2430"`, `fill="#c9b8cf"`, `fill="#f5f2f6"`]) expect(css).toContain(attr);
  });

  it.each(Object.keys(PALETTES) as ThemeId[])("%s: signs read on both plates", (id) => {
    const p = PALETTES[id];
    expect(contrast(p.ink, p.paper)).toBeGreaterThan(4);
    expect(contrast(p.ink, p.grid)).toBeGreaterThan(4);
  });
});
