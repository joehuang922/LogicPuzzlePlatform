/**
 * Cosmetics unlocked by XP (API lib/cosmetics.ts holds the catalog and the
 * unlock rules; ids here must match it and Android's ui/theme/Cosmetics.kt).
 *
 * A board theme recolors every board without touching it: boards draw with
 * literal neutral colors (white paper, near-black ink, grey grid lines,
 * ROOM_SHADE), and the theme's CSS maps each of those, as an SVG fill or
 * stroke attribute, to the theme's color for that role. Semantic colors
 * (errors, paths, highlights in color) are left alone. A line style restyles
 * the player's loop or path, the elements boards tag `player-line`.
 *
 * The chosen theme, line style, frame and title are kept on this device.
 */

export type ThemeId =
  | "classic" | "graphite" | "midnight" | "sakura" | "blueprint" | "chalkboard" | "sumi" | "mono"
  // Focus-collection (campaign) themes: one per publisher, and Library for 3 finished.
  | "nagaoka" | "gakken" | "nikoli" | "cosmic" | "library";
export type LineId = "classic" | "pencil" | "marker" | "ink" | "neon" | "gold" | "bookmark" | "laurel" | "giant";
export type FrameId = "none" | "bronze" | "silver" | "gold" | "grid";

/** The neutral roles a board's colors fall into. */
export interface BoardPalette {
  /** Cell and board background. */
  paper: string;
  /** Walls, clues, the player's dark marks and shaded cells. */
  ink: string;
  /** Secondary text and lines. */
  soft: string;
  /** Thin grid lines. */
  grid: string;
  /** Mid greys: dots, crosses, faint lines. */
  muted: string;
  /** ROOM_SHADE: mid-tone against `ink`, so room walls read through shaded cells. */
  shade: string;
  /** Pale cursor and selection tints. */
  highlight: string;
}

export const PALETTES: Record<ThemeId, BoardPalette> = {
  classic: { paper: "#ffffff", ink: "#222222", soft: "#555555", grid: "#bbbbbb", muted: "#888888", shade: "#9e9e9e", highlight: "#e3f2fd" },
  graphite: { paper: "#f3efe3", ink: "#2f2d29", soft: "#4a4740", grid: "#cfc6b0", muted: "#8f887a", shade: "#a49c8a", highlight: "#efe0b4" },
  midnight: { paper: "#12151c", ink: "#d5dbe8", soft: "#aab3c5", grid: "#2f3644", muted: "#6b7488", shade: "#566177", highlight: "#243049" },
  sakura: { paper: "#fdf3f5", ink: "#4b2833", soft: "#6d4450", grid: "#ecd0d7", muted: "#b98d98", shade: "#d9a3b0", highlight: "#e6f0da" },
  blueprint: { paper: "#1f4f8f", ink: "#f2f6ff", soft: "#cfdcf2", grid: "#4f77ad", muted: "#8fb0dd", shade: "#5d87c0", highlight: "#2d64a8" },
  chalkboard: { paper: "#2e4a3b", ink: "#eef2e8", soft: "#cdd6c8", grid: "#4d6a5a", muted: "#8fa596", shade: "#6f8a7a", highlight: "#3e5d4c" },
  sumi: { paper: "#f6f0e2", ink: "#1c1a17", soft: "#3d3a34", grid: "#d8ccb4", muted: "#9c8f78", shade: "#7d93bd", highlight: "#f3dcd2" },
  mono: { paper: "#fafafa", ink: "#000000", soft: "#222222", grid: "#9a9a9a", muted: "#666666", shade: "#bdbdbd", highlight: "#e6e6e6" },
  nagaoka: { paper: "#f2f7fb", ink: "#14324a", soft: "#355a78", grid: "#c3d6e6", muted: "#7d9ab3", shade: "#8fb1cf", highlight: "#fff1c9" },
  gakken: { paper: "#f4f8ef", ink: "#233320", soft: "#44573f", grid: "#cddbc4", muted: "#8aa081", shade: "#a3bd96", highlight: "#fff2c7" },
  nikoli: { paper: "#fbf7ec", ink: "#1a1a1a", soft: "#3b3833", grid: "#c9c0aa", muted: "#8a8170", shade: "#b0a690", highlight: "#fde3cf" },
  cosmic: { paper: "#f5f2fa", ink: "#2b2140", soft: "#4d4266", grid: "#d6cfe6", muted: "#9188ab", shade: "#a99bc9", highlight: "#e3f4ec" },
  library: { paper: "#2b211a", ink: "#f1e6d2", soft: "#d6c7ad", grid: "#4a3a2c", muted: "#8f7a60", shade: "#6e5a44", highlight: "#4a3826" },
};

/** The literal colors boards draw with, by role. Matched case-insensitively. */
const ROLE_COLORS: Record<keyof BoardPalette, string[]> = {
  paper: ["white", "#fff", "#ffffff", "#fafafa", "#f1f1f1", "#f0f0f0", "#eee", "#eeeeee", "#f5f2f6"],
  ink: ["black", "#000", "#000000", "#111", "#111111", "#222", "#222222", "#333", "#333333", "#3a2430"],
  soft: ["#444", "#555", "#555555", "#4b5563", "#374151", "#1f2937"],
  grid: ["#ccc", "#ddd", "#d9d9d9", "#d0d0d0", "#bbb", "#bbbbbb", "#aaa", "#a8a8a8", "#c9b8cf"],
  muted: ["#999", "#9a9a9a", "#888", "#888888", "#8c8c8c", "#777", "#6f6f6f", "#666", "#9ca3af"],
  shade: ["#9e9e9e"],
  highlight: [
    "#e3f2fd", "#e0e8ff", "#dde8ff", "#dbe8ff", "#dbe8fb", "#e8f2fc", "#bbdefb",
    "#fff8e1", "#fff59d", "#ffe082", "#fff6c2", "#fff3c4", "#fff3b0",
  ],
};

export interface LineStyle {
  /** Stroke color; a palette role name or a color. */
  color: keyof BoardPalette | string;
  width: number;
  opacity?: number;
  /** A CSS filter, e.g. a glow. */
  filter?: string;
}

export const LINE_STYLES: Record<LineId, LineStyle | null> = {
  classic: null,
  pencil: { color: "soft", width: 2, opacity: 0.85 },
  marker: { color: "#e0583a", width: 7, opacity: 0.85 },
  ink: { color: "ink", width: 5 },
  neon: { color: "#5ef0ff", width: 3.5, filter: "drop-shadow(0 0 2px #22d3ee) drop-shadow(0 0 5px #22d3ee)" },
  gold: { color: "#d4a72c", width: 5, filter: "drop-shadow(0 0 1.5px rgba(120, 80, 0, 0.8))" },
  bookmark: { color: "#b3261e", width: 4.5 },
  laurel: { color: "#2e7d32", width: 5, filter: "drop-shadow(0 0 2px #a5d6a7)" },
  giant: { color: "ink", width: 9 },
};

/** Error strokes boards put on a player line; a line style leaves those red. */
const ERROR_STROKES = ["#d33", "#d32f2f", "#dc2626", "#ef4444", "#e02424", "#c33", "#c00"];

export const FRAME_COLORS: Record<FrameId, { ring: string; accent?: string } | null> = {
  none: null,
  bronze: { ring: "#b07a4b" },
  silver: { ring: "#a9b1c0", accent: "#d5dae3" },
  gold: { ring: "#d4ab2f", accent: "#f1d77a" },
  grid: { ring: "#7e57c2", accent: "#e7e9f0" },
};

function lineColor(style: LineStyle, palette: BoardPalette): string {
  return style.color in palette ? palette[style.color as keyof BoardPalette] : style.color;
}

/** The CSS for boards inside `.board-theme.theme-<id>.line-<id>`. */
export function boardThemeCss(theme: ThemeId, line: LineId): string {
  const p = PALETTES[theme] ?? PALETTES.classic;
  const scope = `.board-theme.theme-${theme}.line-${line}`;
  const rules: string[] = [];
  if (theme !== "classic") {
    rules.push(`${scope} svg { background: ${p.paper}; }`);
    rules.push(`${scope} svg text:not([fill]) { fill: ${p.ink}; }`);
    for (const role of Object.keys(ROLE_COLORS) as (keyof BoardPalette)[]) {
      const values = ROLE_COLORS[role];
      rules.push(`${values.map((v) => `${scope} [fill="${v}" i]`).join(", ")} { fill: ${p[role]}; }`);
      rules.push(`${values.map((v) => `${scope} [stroke="${v}" i]`).join(", ")} { stroke: ${p[role]}; }`);
    }
  }
  const style = LINE_STYLES[line];
  if (style) {
    const notError = ERROR_STROKES.map((c) => `:not([stroke="${c}" i])`).join("");
    rules.push(
      `${scope} .player-line${notError} { stroke: ${lineColor(style, p)}; stroke-width: ${style.width}px;` +
        `${style.opacity != null ? ` stroke-opacity: ${style.opacity};` : ""}` +
        `${style.filter ? ` filter: ${style.filter};` : ""} }`
    );
  }
  return rules.join("\n");
}

// --- The player's choices (this device) -----------------------------------

export interface CosmeticChoice {
  theme: ThemeId;
  line: LineId;
  frame: FrameId;
  /** A title id from the API's catalog; "none" for no title. */
  title: string;
  /** The theme boards use while the device is in dark mode, or "same" for `theme`. */
  darkTheme: ThemeId | typeof SAME_THEME;
}

export const SAME_THEME = "same";

/** The themes offered for dark mode: those drawn on a dark board. */
export const DARK_THEMES: ThemeId[] = ["midnight", "blueprint", "chalkboard", "library"];

const DEFAULT_CHOICE: CosmeticChoice = { theme: "classic", line: "classic", frame: "none", title: "none", darkTheme: SAME_THEME };
const STORAGE_KEY = "cosmetics";
const listeners = new Set<() => void>();

let current: CosmeticChoice | null = null;

/** The current choice (read once from storage, then kept in memory). */
export function loadCosmetics(): CosmeticChoice {
  if (current === null) current = readStoredCosmetics();
  return current;
}

function readStoredCosmetics(): CosmeticChoice {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CHOICE;
    const saved = JSON.parse(raw) as Partial<CosmeticChoice>;
    return {
      theme: saved.theme && saved.theme in PALETTES ? saved.theme : DEFAULT_CHOICE.theme,
      line: saved.line && saved.line in LINE_STYLES ? saved.line : DEFAULT_CHOICE.line,
      frame: saved.frame && saved.frame in FRAME_COLORS ? saved.frame : DEFAULT_CHOICE.frame,
      title: typeof saved.title === "string" ? saved.title : DEFAULT_CHOICE.title,
      darkTheme: saved.darkTheme && DARK_THEMES.includes(saved.darkTheme as ThemeId) ? saved.darkTheme : SAME_THEME,
    };
  } catch {
    return DEFAULT_CHOICE;
  }
}

export function saveCosmetics(choice: CosmeticChoice) {
  current = choice;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(choice));
  } catch {
    // Storage unavailable: the choice lasts until reload.
  }
  listeners.forEach((l) => l());
}

/** Also called when the device switches between light and dark mode. */
export function onCosmeticsChange(listener: () => void): () => void {
  watchDarkMode();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// --- Dark mode -------------------------------------------------------------

const DARK_QUERY = "(prefers-color-scheme: dark)";
let darkMedia: MediaQueryList | null | undefined;

function darkModeQuery(): MediaQueryList | null {
  if (darkMedia === undefined) {
    darkMedia = typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(DARK_QUERY) : null;
  }
  return darkMedia;
}

let watching = false;
function watchDarkMode() {
  const media = darkModeQuery();
  if (watching || !media) return;
  watching = true;
  media.addEventListener?.("change", () => listeners.forEach((l) => l()));
}

/** Whether the device is in dark mode. */
export function systemDark(): boolean {
  return darkModeQuery()?.matches ?? false;
}

/** The theme boards draw in, given whether the device is in dark mode. */
export function boardThemeOf(choice: CosmeticChoice, dark: boolean = systemDark()): ThemeId {
  return dark && choice.darkTheme !== SAME_THEME ? choice.darkTheme : choice.theme;
}
