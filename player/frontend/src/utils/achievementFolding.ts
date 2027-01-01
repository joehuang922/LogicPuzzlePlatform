/** Folds achievement levels into one row per series, grouped by category, for the
 *  Profile page. Mirrors the Android app's AchievementFolding.kt. */
import type { ProfileAchievement, ProfileAchievementSeries } from "../api/client";

export interface SeriesRow {
  id: string;
  name: string;
  category: string;
  progress: number;
  /** Every level, lowest first. */
  levels: ProfileAchievement[];
  /** Levels unlocked (an unlock is permanent, even if progress later drops). */
  reached: number;
  /** Highest unlocked level, or null when none is. */
  current: ProfileAchievement | null;
  /** Lowest locked level, or null when all are unlocked. */
  next: ProfileAchievement | null;
}

export interface AchievementSection {
  category: string;
  label: string;
  rows: SeriesRow[];
  /** Series with no progress and nothing unlocked, listed apart (per-type only). */
  notStarted: SeriesRow[];
  unlocked: number;
  total: number;
}

const SECTIONS: { category: string; label: string }[] = [
  { category: "total", label: "Solving" },
  { category: "diversity", label: "Variety" },
  { category: "difficulty", label: "Difficulty" },
  { category: "collection", label: "Collections" },
  { category: "relay", label: "Relays" },
  { category: "type", label: "Per type" },
];

export function foldAchievements(
  achievements: ProfileAchievement[],
  series: ProfileAchievementSeries[]
): AchievementSection[] {
  const levelsBySeries = new Map<string, ProfileAchievement[]>();
  for (const a of achievements) {
    const list = levelsBySeries.get(a.series) ?? [];
    list.push(a);
    levelsBySeries.set(a.series, list);
  }

  const rows: SeriesRow[] = series
    .filter((s) => levelsBySeries.has(s.id))
    .map((s) => {
      const levels = [...levelsBySeries.get(s.id)!].sort((a, b) => a.tier - b.tier);
      const unlocked = levels.filter((l) => l.unlocked);
      return {
        id: s.id,
        name: s.name,
        category: s.category,
        progress: s.progress,
        levels,
        reached: unlocked.length,
        current: unlocked[unlocked.length - 1] ?? null,
        next: levels.find((l) => !l.unlocked) ?? null,
      };
    });

  const known = new Set(SECTIONS.map((s) => s.category));
  const extra = [...new Set(rows.map((r) => r.category).filter((c) => !known.has(c)))];
  return [...SECTIONS, ...extra.map((c) => ({ category: c, label: c }))]
    .map(({ category, label }) => {
      let inSection = rows.filter((r) => r.category === category);
      let notStarted: SeriesRow[] = [];
      if (category === "type") {
        notStarted = inSection.filter((r) => r.progress === 0 && r.reached === 0);
        inSection = inSection
          .filter((r) => !notStarted.includes(r))
          .sort((a, b) => b.progress - a.progress || a.name.localeCompare(b.name));
      }
      const all = [...inSection, ...notStarted];
      return {
        category,
        label,
        rows: inSection,
        notStarted,
        unlocked: all.reduce((n, r) => n + r.reached, 0),
        total: all.reduce((n, r) => n + r.levels.length, 0),
      };
    })
    .filter((s) => s.total > 0);
}

/** "Puzzles solved: Level 4" for a multi-level unlock; the level's name otherwise. */
export function unlockTitle(a: { name: string; seriesName?: string; tier?: number; tierCount?: number }): string {
  return a.seriesName && (a.tierCount ?? 1) > 1 ? `${a.seriesName}: Level ${a.tier} · ${a.name}` : a.name;
}
