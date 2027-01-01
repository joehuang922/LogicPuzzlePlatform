import { executeStatement } from "./db";
import {
  DATETIME_FMT,
  evaluateMission,
  isExtraSlot,
  longParam,
  MissionKind,
  MissionParams,
  Period,
  strParam,
  WindowSolve,
} from "./missions";
import { SizeTag, sizeTag } from "./sizeTag";
import { CosmeticView, cosmeticsFor } from "./cosmetics";
import { SIZE_MULTIPLIER, SOLVE_XP, solveXp } from "./solveXp";
import {
  CampaignBook,
  campaignRecordsAt,
  CampaignRecord,
  finishedCampaignsAt,
  loadCampaignBooks,
  milestoneXp,
} from "./campaigns";
import { RelayRun, loadRelayRuns, runBefore } from "./relayPlay";

/**
 * XP and levels. Nothing is stored: XP is counted from what the player has
 * done, like mission progress.
 * - Each solved puzzle (counted once, however often it's replayed) earns
 *   solve XP by difficulty, times its size (BIG x3, GIANT x6). Solve XP also
 *   goes to that puzzle type's mastery.
 * - Each completed mission earns XP by period, and completing every mission
 *   of a period's normal set earns a set bonus (the missions a focus
 *   collection adds pay their own XP but aren't needed for it). Mission XP counts toward the overall level
 *   only.
 * - A focus campaign's book pays quarter milestones (lib/campaigns.ts), sized
 *   by the book's total solve XP; overall level only.
 * - A completed relay pays a bonus, half its questions' solve XP
 *   (lib/relayPlay.ts); overall level only.
 * The overall level and each type's mastery level sit on the same curve
 * shape: going from level n to n+1 costs round(scale * n^1.5).
 * Changing a number here re-levels everyone, past solves included.
 */

export { SOLVE_XP, SIZE_MULTIPLIER, solveXp };
export const MISSION_XP: Record<Period, number> = { day: 25, week: 100, month: 300 };
export const SET_BONUS_XP: Record<Period, number> = { day: 50, week: 150, month: 300 };
export const LEVEL_SCALE = 100;
export const MASTERY_SCALE = 50;

/** XP needed to go from `level` to `level + 1`. */
export function levelCost(level: number, scale: number): number {
  return Math.round(scale * Math.pow(level, 1.5));
}

export interface LevelProgress {
  level: number;
  /** Total XP at which this level started and the next one starts. */
  levelStartXp: number;
  nextLevelXp: number;
}

/** The level reached with `xp` in total; everyone starts at level 1. */
export function levelFor(xp: number, scale: number): LevelProgress {
  let level = 1;
  let start = 0;
  for (;;) {
    const next = start + levelCost(level, scale);
    if (xp < next) return { level, levelStartXp: start, nextLevelXp: next };
    start = next;
    level++;
  }
}

// --- Counting ---------------------------------------------------------------

/** A puzzle the player has solved at least once. */
export interface SolvedPuzzle {
  typeId: number;
  difficulty: number;
  size: SizeTag | null;
}

export interface MissionRecord {
  period: Period;
  periodStart: string;
  completed: boolean;
  /** Added by the focus collection: not needed for the set bonus. */
  extra?: boolean;
}

export interface TypeMastery extends LevelProgress {
  typeId: number;
  xp: number;
  solved: number;
}

export interface XpSummary extends LevelProgress {
  total: number;
  fromSolves: number;
  fromMissions: number;
  fromSetBonuses: number;
  /** Focus-campaign milestones (lib/campaigns.ts). */
  fromCampaigns: number;
  /** Completed relays (lib/relayPlay.ts). */
  fromRelays: number;
  /** Types with at least one solve, most XP first. */
  mastery: TypeMastery[];
}

export function summarizeXp(
  solved: SolvedPuzzle[],
  missions: MissionRecord[],
  campaigns: CampaignRecord[] = [],
  relays: { xp: number }[] = []
): XpSummary {
  let fromSolves = 0;
  const byType = new Map<number, { xp: number; solved: number }>();
  for (const p of solved) {
    const xp = solveXp(p.difficulty, p.size);
    fromSolves += xp;
    const t = byType.get(p.typeId) ?? { xp: 0, solved: 0 };
    t.xp += xp;
    t.solved++;
    byType.set(p.typeId, t);
  }

  let fromMissions = 0;
  const sets = new Map<string, { period: Period; all: boolean }>();
  for (const m of missions) {
    if (m.completed) fromMissions += MISSION_XP[m.period];
    if (m.extra) continue;
    const key = `${m.period}/${m.periodStart}`;
    const set = sets.get(key) ?? { period: m.period, all: true };
    set.all &&= m.completed;
    sets.set(key, set);
  }
  let fromSetBonuses = 0;
  for (const s of sets.values()) if (s.all) fromSetBonuses += SET_BONUS_XP[s.period];

  const fromCampaigns = campaigns.reduce((sum, c) => sum + milestoneXp(c), 0);
  const fromRelays = relays.reduce((sum, r) => sum + r.xp, 0);
  const total = fromSolves + fromMissions + fromSetBonuses + fromCampaigns + fromRelays;
  const mastery = [...byType.entries()]
    .map(([typeId, t]) => ({ typeId, ...t, ...levelFor(t.xp, MASTERY_SCALE) }))
    .sort((a, b) => b.xp - a.xp || a.typeId - b.typeId);
  return { total, fromSolves, fromMissions, fromSetBonuses, fromCampaigns, fromRelays, ...levelFor(total, LEVEL_SCALE), mastery };
}

/** A finish of a question; replays included. */
export type Finish = WindowSolve;

/** Missions count a question's first finish inside their window. */
export function solvesInWindow(finishes: Finish[], start: string, end: string): WindowSolve[] {
  const first = new Map<string, WindowSolve>();
  for (const f of finishes) {
    if (f.finishedAt < start || f.finishedAt >= end) continue;
    const prev = first.get(f.question);
    if (!prev || f.finishedAt < prev.finishedAt) first.set(f.question, f);
  }
  return [...first.values()];
}

// --- Solve report -------------------------------------------------------------

/** A solved puzzle with when it was first finished ("YYYY-MM-DD HH:MM:SS" UTC). */
export interface DatedSolve extends SolvedPuzzle {
  firstFinishedAt: string;
}

/** A mission with when it was completed (null: not yet). */
export interface DatedMission {
  period: Period;
  periodStart: string;
  completedAt: string | null;
  extra?: boolean;
}

/** What a finish earned: the XP gained since `since` and where the levels stand now. */
export interface SolveXp extends LevelProgress {
  /** All XP gained: solve XP plus missions and set bonuses those solves completed. */
  earned: number;
  fromSolves: number;
  /** Missions and set bonuses those solves completed. */
  fromMissions: number;
  /** Focus-campaign milestones those solves reached. */
  fromCampaigns: number;
  /** Relay bonuses those solves earned, and the relays they completed. */
  fromRelays: number;
  relaysCompleted: { groupId: number; name: string | null; length: number; members: number; xp: number }[];
  total: number;
  previousLevel: number;
  /** The finished puzzle's type: its mastery now and the level before. */
  type: LevelProgress & { typeId: number; label: string; xp: number; earned: number; previousLevel: number };
  /** Cosmetics unlocked by this gain (lib/cosmetics.ts). */
  unlocked: CosmeticView[];
}

/**
 * The XP gained by everything finished at or after `since` (the solve that was
 * just made; a sync may carry several), comparing the player's state before it
 * with the state now. A replayed puzzle earns no solve XP: its first finish is
 * earlier.
 */
export function solveGain(
  solves: DatedSolve[],
  missions: DatedMission[],
  since: string,
  typeId: number,
  labels: Map<number, string>,
  books: CampaignBook[] = [],
  relays: RelayRun[] = []
): SolveXp {
  const asRecords = (ms: DatedMission[], cut: string | null): MissionRecord[] =>
    ms.map((m) => ({
      period: m.period,
      periodStart: m.periodStart,
      completed: m.completedAt !== null && (cut === null || m.completedAt < cut),
      extra: m.extra,
    }));
  const beforeSolved = solves.filter((p) => p.firstFinishedAt < since);
  // Each relay's run as it stood before these solves (shorter, for a continued relay,
  // or none); the relays whose run they completed or extended.
  const relaysBefore = relays.map((r) => runBefore(r, since)).filter((r): r is { length: number; xp: number } => r !== null);
  const relaysNow = relays.filter((r) => r.completedAt >= since);
  const before = summarizeXp(beforeSolved, asRecords(missions, since), campaignRecordsAt(books, since), relaysBefore);
  const after = summarizeXp(solves, asRecords(missions, null), campaignRecordsAt(books, null), relays);

  const typeAfter = after.mastery.find((m) => m.typeId === typeId);
  const typeBefore = before.mastery.find((m) => m.typeId === typeId);
  const typeXp = typeAfter?.xp ?? 0;
  const typeLevel = levelFor(typeXp, MASTERY_SCALE);

  const was = new Set(
    cosmeticsFor(before, beforeSolved, labels, finishedCampaignsAt(books, since))
      .filter((c) => c.unlocked)
      .map((c) => `${c.kind}/${c.id}`)
  );
  const unlocked = cosmeticsFor(after, solves, labels, finishedCampaignsAt(books, null)).filter(
    (c) => c.unlocked && !was.has(`${c.kind}/${c.id}`)
  );

  const fromSolves = after.fromSolves - before.fromSolves;
  const fromCampaigns = after.fromCampaigns - before.fromCampaigns;
  const fromRelays = after.fromRelays - before.fromRelays;
  return {
    earned: after.total - before.total,
    fromSolves,
    fromMissions: after.total - before.total - fromSolves - fromCampaigns - fromRelays,
    fromCampaigns,
    fromRelays,
    relaysCompleted: relaysNow.map((r) => ({ groupId: r.groupId, name: r.name, length: r.length, members: r.members, xp: r.xp })),
    total: after.total,
    level: after.level,
    levelStartXp: after.levelStartXp,
    nextLevelXp: after.nextLevelXp,
    previousLevel: before.level,
    type: {
      typeId,
      label: labels.get(typeId) ?? `Type ${typeId}`,
      xp: typeXp,
      earned: typeXp - (typeBefore?.xp ?? 0),
      ...typeLevel,
      previousLevel: levelFor(typeBefore?.xp ?? 0, MASTERY_SCALE).level,
    },
    unlocked,
  };
}

// --- DB ---------------------------------------------------------------------

export interface XpView extends XpSummary {
  mastery: (TypeMastery & { label: string })[];
  rewards: { mission: Record<Period, number>; setBonus: Record<Period, number> };
  /** Themes, line styles, frames and titles, with what unlocks each (lib/cosmetics.ts). */
  cosmetics: CosmeticView[];
}

interface XpState {
  solves: DatedSolve[];
  missions: DatedMission[];
  labels: Map<number, string>;
  books: CampaignBook[];
  relays: RelayRun[];
}

/** Everything XP is counted from, settling missions finished but not yet stamped. */
async function loadXpState(playerId: number): Promise<XpState> {
  const player = longParam("player", playerId);
  const [solvedResult, missionResult, typesResult, books, relays] = await Promise.all([
    executeStatement(
      `SELECT pq.puzzle_type AS type_id, pq.difficulty, pq.width, pq.height,
              JSON_LENGTH(pq.canon_repr, '$.subboards') AS subboards,
              JSON_LENGTH(pq.canon_repr, '$.hints') AS hint_rows,
              DATE_FORMAT(f.first_finished_at, ${DATETIME_FMT}) AS first_finished_at
       FROM puzzle_questions pq
       JOIN (
         SELECT question, MIN(finished_at) AS first_finished_at
         FROM player_attempt
         WHERE player = :player AND finished_at IS NOT NULL
         GROUP BY question
       ) f ON f.question = pq.id`,
      [player]
    ),
    executeStatement(
      `SELECT id, period, slot, DATE_FORMAT(period_start, '%Y-%m-%d') AS period_start,
              DATE_FORMAT(window_start, ${DATETIME_FMT}) AS window_start,
              DATE_FORMAT(window_end, ${DATETIME_FMT}) AS window_end,
              kind, params, target,
              DATE_FORMAT(completed_at, ${DATETIME_FMT}) AS completed_at
       FROM player_mission WHERE player = :player`,
      [player]
    ),
    executeStatement(`SELECT id, jp_label FROM puzzle_types`),
    loadCampaignBooks(playerId),
    loadRelayRuns(playerId),
  ]);

  const solves: DatedSolve[] = solvedResult.records.map((r) => {
    const typeId = r.type_id as number;
    return {
      typeId,
      difficulty: r.difficulty as number,
      size: sizeTag({
        puzzleType: typeId,
        width: (r.width as number | null) ?? null,
        height: (r.height as number | null) ?? null,
        subboards: (r.subboards as number | null) ?? null,
        hintRows: (r.hint_rows as number | null) ?? null,
      }),
      firstFinishedAt: r.first_finished_at as string,
    };
  });

  const rows = missionResult.records.map((r) => ({
    id: r.id as number,
    period: r.period as Period,
    extra: isExtraSlot(r.slot as number),
    periodStart: r.period_start as string,
    windowStart: r.window_start as string,
    windowEnd: r.window_end as string,
    kind: r.kind as MissionKind,
    params: JSON.parse((r.params as string) || "{}") as MissionParams,
    target: r.target as number,
    completedAt: (r.completed_at as string | null) ?? null,
  }));

  // completed_at is stamped when the Profile shows a mission; one finished
  // in a period the player never looked at is settled here.
  const open = rows.filter((r) => !r.completedAt);
  if (open.length > 0) {
    const from = open.map((r) => r.windowStart).sort()[0];
    const finishesResult = await executeStatement(
      `SELECT pa.question, pq.puzzle_type AS type_id, pq.difficulty, pq.src_collection,
              DATE_FORMAT(pa.finished_at, ${DATETIME_FMT}) AS finished_at
       FROM player_attempt pa
       JOIN puzzle_questions pq ON pq.id = pa.question
       WHERE pa.player = :player AND pa.finished_at >= :from`,
      [player, strParam("from", from)]
    );
    const finishes: Finish[] = finishesResult.records.map((r) => ({
      question: r.question as string,
      typeId: r.type_id as number,
      difficulty: r.difficulty as number,
      finishedAt: r.finished_at as string,
      collection: (r.src_collection as number | null) ?? null,
    }));
    for (const r of open) {
      const { completedAt } = evaluateMission(r, solvesInWindow(finishes, r.windowStart, r.windowEnd));
      if (!completedAt) continue;
      r.completedAt = completedAt;
      await executeStatement(
        `UPDATE player_mission SET completed_at = :completedAt WHERE id = :id AND completed_at IS NULL`,
        [strParam("completedAt", completedAt), longParam("id", r.id)]
      );
    }
  }

  const labels = new Map(typesResult.records.map((r) => [r.id as number, r.jp_label as string]));
  return { solves, missions: rows, labels, books, relays };
}

export async function getPlayerXp(playerId: number): Promise<XpView> {
  const { solves, missions, labels, books, relays } = await loadXpState(playerId);
  const summary = summarizeXp(
    solves,
    missions.map((m) => ({ period: m.period, periodStart: m.periodStart, completed: m.completedAt !== null, extra: m.extra })),
    campaignRecordsAt(books, null),
    relays
  );
  return {
    ...summary,
    mastery: summary.mastery.map((m) => ({ ...m, label: labels.get(m.typeId) ?? `Type ${m.typeId}` })),
    rewards: { mission: MISSION_XP, setBonus: SET_BONUS_XP },
    cosmetics: cosmeticsFor(summary, solves, labels, finishedCampaignsAt(books, null)),
  };
}

/**
 * The XP report for a finish (lib/xp.ts solveGain): `since` is when the
 * earliest of the just-finished attempts was finished, `typeId` the type of
 * the puzzle the player just solved.
 */
export async function getSolveXp(playerId: number, since: string, typeId: number): Promise<SolveXp> {
  const { solves, missions, labels, books, relays } = await loadXpState(playerId);
  return solveGain(solves, missions, since, typeId, labels, books, relays);
}

/**
 * The XP report for attempts just finished, or null when there are none. Best
 * effort: a failure here must never fail the save it reports on.
 */
export async function solveXpForAttempts(playerId: number, attemptIds: string[]): Promise<SolveXp | null> {
  if (attemptIds.length === 0) return null;
  try {
    const params = attemptIds.map((id, i) => strParam(`a${i}`, id));
    const result = await executeStatement(
      `SELECT pq.puzzle_type AS type_id, DATE_FORMAT(pa.finished_at, ${DATETIME_FMT}) AS finished_at
       FROM player_attempt pa JOIN puzzle_questions pq ON pq.id = pa.question
       WHERE pa.player = :player AND pa.finished_at IS NOT NULL
         AND pa.id IN (${params.map((p) => `:${p.name}`).join(", ")})
       ORDER BY pa.finished_at`,
      [longParam("player", playerId), ...params]
    );
    if (result.records.length === 0) return null;
    const since = result.records[0].finished_at as string;
    const latestType = result.records[result.records.length - 1].type_id as number;
    return await getSolveXp(playerId, since, latestType);
  } catch (err) {
    console.error("solve XP report failed", err);
    return null;
  }
}
