import { executeStatement } from "./db";
import { loadRelayRuns } from "./relayPlay";

export type AchievementCategory = "total" | "diversity" | "type" | "difficulty" | "collection" | "relay";

/**
 * Every achievement belongs to a series: one measure of the player's stats and
 * the thresholds that unlock its levels ("Solve 5 / 20 / 50 puzzles"). Clients
 * fold a series into one row (highest level reached, progress to the next); a
 * one-level series shows as a plain achievement. Level ids are stored in
 * player_achievement, so they never change once shipped.
 */
export interface AchievementSeries {
  id: string;
  name: string;
  category: AchievementCategory;
  measure: (stats: PlayerStats) => number;
  levels: { id: string; threshold: number; name: string; description: string; icon: string }[];
}

export interface AchievementDefinition {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: AchievementCategory;
  series: string;
  seriesName: string;
  /** 1-based level within the series. */
  tier: number;
  tierCount: number;
  threshold: number;
  evaluate: (stats: PlayerStats) => boolean;
}

export interface PlayerStats {
  totalSolved: number;
  solvedByType: Record<number, number>;
  typesWithSolves: number;
  solvedByDifficulty: Record<number, number>;
  completedCollections: number;
  /** Relays whose chain the player has completed (lib/relayPlay.ts). */
  completedRelays: number;
}

export interface UnlockedAchievement {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  series: string;
  seriesName: string;
  tier: number;
  tierCount: number;
  unlockedAt: string;
}

const TYPE_MILESTONES = [1, 3, 10, 30, 50, 100, 200, 500];

const STATIC_SERIES: AchievementSeries[] = [
  {
    id: "total_solved",
    name: "Puzzles solved",
    category: "total",
    measure: (s) => s.totalSolved,
    levels: [
      { id: "total_solved_1", threshold: 1, name: "First Steps", description: "Solve your first puzzle", icon: "🎯" },
      { id: "total_solved_5", threshold: 5, name: "Getting Started", description: "Solve 5 puzzles", icon: "⭐" },
      { id: "total_solved_20", threshold: 20, name: "Dedicated", description: "Solve 20 puzzles", icon: "🌟" },
      { id: "total_solved_50", threshold: 50, name: "Puzzle Master", description: "Solve 50 puzzles", icon: "🏆" },
      { id: "total_solved_100", threshold: 100, name: "Century", description: "Solve 100 puzzles", icon: "💯" },
    ],
  },
  {
    id: "type_diversity",
    name: "Puzzle types",
    category: "diversity",
    measure: (s) => s.typesWithSolves,
    levels: [
      { id: "type_diversity_3", threshold: 3, name: "Explorer", description: "Solve puzzles of 3 different types", icon: "🧭" },
      { id: "type_diversity_5", threshold: 5, name: "Polymath", description: "Solve puzzles of 5 different types", icon: "🎓" },
    ],
  },
  {
    id: "difficulty_hard",
    name: "Hard+ puzzles",
    category: "difficulty",
    measure: (s) => (s.solvedByDifficulty[4] ?? 0) + (s.solvedByDifficulty[5] ?? 0),
    levels: [
      { id: "difficulty_hard_1", threshold: 1, name: "Challenger", description: "Solve a Hard+ puzzle", icon: "💪" },
    ],
  },
  {
    id: "difficulty_superhard",
    name: "Super-Hard puzzles",
    category: "difficulty",
    measure: (s) => s.solvedByDifficulty[5] ?? 0,
    levels: [
      { id: "difficulty_superhard_1", threshold: 1, name: "Fearless", description: "Solve a Super-Hard puzzle", icon: "🔥" },
    ],
  },
  {
    id: "collection_complete",
    name: "Collections completed",
    category: "collection",
    measure: (s) => s.completedCollections,
    levels: [
      { id: "collection_complete_1", threshold: 1, name: "Completionist", description: "Complete a sealed collection (10+ puzzles)", icon: "📚" },
      { id: "collection_complete_3", threshold: 3, name: "Collector", description: "Complete 3 sealed collections (10+ puzzles)", icon: "🏅" },
    ],
  },
  {
    id: "relay_complete",
    name: "Relays completed",
    category: "relay",
    measure: (s) => s.completedRelays,
    levels: [
      { id: "relay_complete_1", threshold: 1, name: "Baton Pass", description: "Complete a question relay", icon: "🏃" },
      { id: "relay_complete_3", threshold: 3, name: "Relay Runner", description: "Complete 3 question relays", icon: "🎽" },
      { id: "relay_complete_10", threshold: 10, name: "Anchor Leg", description: "Complete 10 question relays", icon: "🏁" },
    ],
  },
];

export function typeSeries(types: { id: number; jpLabel: string }[]): AchievementSeries[] {
  return types.map((t) => ({
    id: `type_${t.id}`,
    name: t.jpLabel,
    category: "type" as const,
    measure: (s: PlayerStats) => s.solvedByType[t.id] ?? 0,
    levels: TYPE_MILESTONES.map((n) => ({
      id: `type_${t.id}_solved_${n}`,
      threshold: n,
      name: `${t.jpLabel} x${n}`,
      description: `Solve ${n} ${t.jpLabel} puzzle${n > 1 ? "s" : ""}`,
      icon: "🧩",
    })),
  }));
}

/** The flat level list of some series, in series order then level order. */
export function definitionsOf(series: AchievementSeries[]): AchievementDefinition[] {
  return series.flatMap((s) =>
    s.levels.map((l, i) => ({
      id: l.id,
      name: l.name,
      description: l.description,
      icon: l.icon,
      category: s.category,
      series: s.id,
      seriesName: s.name,
      tier: i + 1,
      tierCount: s.levels.length,
      threshold: l.threshold,
      evaluate: (stats: PlayerStats) => s.measure(stats) >= l.threshold,
    }))
  );
}

export async function getAllSeries(): Promise<AchievementSeries[]> {
  const result = await executeStatement(
    `SELECT id, name, jp_label AS jpLabel FROM puzzle_types ORDER BY name`
  );
  const types = result.records.map((r) => ({
    id: r.id as number,
    jpLabel: r.jpLabel as string,
  }));
  return [...STATIC_SERIES, ...typeSeries(types)];
}

export async function getAllDefinitions(): Promise<AchievementDefinition[]> {
  return definitionsOf(await getAllSeries());
}

export async function computePlayerStats(playerId: number): Promise<PlayerStats> {
  const mainResult = await executeStatement(
    `SELECT
       pq.puzzle_type AS type_id,
       pq.difficulty,
       COUNT(DISTINCT pa.question) AS cnt
     FROM player_attempt pa
     JOIN puzzle_questions pq ON pq.id = pa.question
     WHERE pa.player = :player AND pa.finished_at IS NOT NULL
     GROUP BY pq.puzzle_type, pq.difficulty`,
    [{ name: "player", value: { longValue: playerId } }]
  );

  let totalSolved = 0;
  const solvedByType: Record<number, number> = {};
  const solvedByDifficulty: Record<number, number> = {};

  for (const row of mainResult.records) {
    const count = row.cnt as number;
    const typeId = row.type_id as number;
    const diff = row.difficulty as number;
    totalSolved += count;
    solvedByType[typeId] = (solvedByType[typeId] ?? 0) + count;
    solvedByDifficulty[diff] = (solvedByDifficulty[diff] ?? 0) + count;
  }

  // A completed collection: a sealed one with every live puzzle solved
  // (docs/collection-campaigns.md). Unsealed ones can still grow, and deleted
  // puzzles don't count. Unlocks already stored are kept.
  const collResult = await executeStatement(
    `SELECT pc.id
     FROM puzzle_collections pc
     JOIN puzzle_questions pq ON pq.src_collection = pc.id AND pq.deleted_at IS NULL
     LEFT JOIN player_attempt pa
       ON pa.question = pq.id AND pa.player = :player AND pa.finished_at IS NOT NULL
     WHERE pc.sealed
     GROUP BY pc.id
     HAVING COUNT(pq.id) >= 10
       AND COUNT(DISTINCT pq.id) = COUNT(DISTINCT pa.question)`,
    [{ name: "player", value: { longValue: playerId } }]
  );

  return {
    totalSolved,
    solvedByType,
    typesWithSolves: Object.keys(solvedByType).length,
    solvedByDifficulty,
    completedCollections: collResult.records.length,
    completedRelays: (await loadRelayRuns(playerId)).length,
  };
}

export async function evaluateAndUnlock(
  playerId: number
): Promise<UnlockedAchievement[]> {
  return (await unlockAndList(playerId)).fresh;
}

async function unlockAndList(playerId: number) {
  const [series, stats, existingResult] = await Promise.all([
    getAllSeries(),
    computePlayerStats(playerId),
    executeStatement(
      `SELECT achievement_id, unlocked_at FROM player_achievement WHERE player = :player`,
      [{ name: "player", value: { longValue: playerId } }]
    ),
  ]);
  const definitions = definitionsOf(series);
  const unlockedAtById = new Map(
    existingResult.records.map((r) => [r.achievement_id as string, r.unlocked_at as string])
  );
  const fresh = await unlockNew(playerId, definitions, stats, new Set(unlockedAtById.keys()));
  for (const f of fresh) unlockedAtById.set(f.id, f.unlockedAt);
  return { series, stats, definitions, unlockedAtById, fresh };
}

async function unlockNew(
  playerId: number,
  definitions: AchievementDefinition[],
  stats: PlayerStats,
  existingIds: Set<string>
): Promise<UnlockedAchievement[]> {
  const fresh = definitions.filter((def) => !existingIds.has(def.id) && def.evaluate(stats));
  if (fresh.length === 0) return [];

  // One insert for every new unlock: a long history can unlock many at once.
  await executeStatement(
    `INSERT IGNORE INTO player_achievement (player, achievement_id) VALUES ${fresh
      .map((_, i) => `(:player, :a${i})`)
      .join(", ")}`,
    [
      { name: "player", value: { longValue: playerId } },
      ...fresh.map((def, i) => ({ name: `a${i}`, value: { stringValue: def.id } })),
    ]
  );

  const unlockedAt = new Date().toISOString();
  return fresh.map((def) => ({
    id: def.id,
    name: def.name,
    description: def.description,
    icon: def.icon,
    category: def.category,
    series: def.series,
    seriesName: def.seriesName,
    tier: def.tier,
    tierCount: def.tierCount,
    unlockedAt,
  }));
}

export interface ProfileAchievements {
  achievements: {
    id: string;
    name: string;
    description: string;
    icon: string;
    category: AchievementCategory;
    series: string;
    tier: number;
    threshold: number;
    unlocked: boolean;
    unlockedAt: string | null;
  }[];
  /** Series in display order; progress is the series' measure today. */
  achievementSeries: { id: string; name: string; category: AchievementCategory; progress: number }[];
}

/** Unlocks what the player has earned, then lists every level and each series' progress. */
export async function profileAchievements(playerId: number): Promise<ProfileAchievements> {
  const { series, stats, definitions, unlockedAtById } = await unlockAndList(playerId);
  return {
    achievements: definitions.map((def) => ({
      id: def.id,
      name: def.name,
      description: def.description,
      icon: def.icon,
      category: def.category,
      series: def.series,
      tier: def.tier,
      threshold: def.threshold,
      unlocked: unlockedAtById.has(def.id),
      unlockedAt: unlockedAtById.get(def.id) ?? null,
    })),
    achievementSeries: series.map((s) => ({
      id: s.id,
      name: s.name,
      category: s.category,
      progress: s.measure(stats),
    })),
  };
}
