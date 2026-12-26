import { executeStatement } from "./db";
import { NONOGRAM, SizeTag, sizeTag } from "./sizeTag";
import { MISSION_XP } from "./xp";
import { loadMissionFocus } from "./campaigns";

/**
 * Periodic missions. Each player gets a fixed set per day, week (Monday start)
 * and month, in their time zone, drawn at random the first time a period with
 * no missions is asked for (GET /profile/missions):
 * - day: solve a puzzle of type A, of type B, of type C (three distinct
 *   non-incubating types, each drawn with odds proportional to the player's
 *   unsolved puzzles of that type, BIG/GIANT ones left out: a type with only
 *   those left is too long for a day), and one Hard+ puzzle;
 * - week: solve 20 puzzles, 10 Hard+ puzzles, and three assigned unsolved BIG
 *   puzzles;
 * - month: two assigned unsolved GIANT puzzles, one of them a nonogram (a BIG
 *   one when no GIANT nonogram is left).
 * A period's assigned puzzles are always of different types, swaps included.
 * A mission is left out when the player hasn't enough unsolved live puzzles
 * for it, and a count is capped at what's left. Puzzles under editorial
 * concern (validation_status none / multiple / unknown: no solution, several,
 * or unverified) are never drawn, nor counted as left.
 *
 * Once per period the player may refresh one changeable mission (a type to
 * solve, or an assigned puzzle) that isn't completed yet: it is redrawn in
 * place and marked `refreshed` in its params, which uses up the period's
 * refresh (POST /profile/missions/refresh).
 *
 * Focus collection (docs/collection-campaigns.md, lib/campaigns.ts): when the
 * player has one, new periods get extra missions from it on top of the normal
 * set, in slots from FOCUS_SLOT up:
 * - day: solve a puzzle of type A and of type B from the book;
 * - week: solve 5 puzzles from the book, and one assigned BIG puzzle of it;
 * - month: one assigned GIANT puzzle of it.
 * They carry `collectionId`, and only solves from that collection count. They
 * pay mission XP, but the period's set bonus needs the normal missions only. A
 * giant book (mostly BIG/GIANT puzzles), or any book with only BIG/GIANT
 * puzzles left to solve, adds one assigned puzzle a week and nothing else, and
 * the normal draw leaves its puzzles out. An assigned focus
 * puzzle already started is picked again first, so a long solve carries over.
 *
 * Progress is never stored: it is counted from player_attempt.finished_at
 * inside the mission's window, frozen in UTC at generation. completed_at is
 * stamped once, at the finish time of the solve that reached the target.
 */

export type Period = "day" | "week" | "month";
export const PERIODS: Period[] = ["day", "week", "month"];

export type MissionKind = "solve_count" | "solve_type" | "solve_hard" | "solve_assigned";

export interface MissionParams {
  typeId?: number;
  minDifficulty?: number;
  /** solve_assigned: the puzzle to solve and its size pill. */
  questionId?: string;
  size?: SizeTag;
  /** Drawn from the player's focus collection: only its solves count. */
  collectionId?: number;
  /** Set on the mission the player refreshed; one per period. */
  refreshed?: boolean;
}

export interface MissionDraft {
  slot: number;
  kind: MissionKind;
  params: MissionParams;
  target: number;
}

/** A solve inside a window: the first finish of a distinct question. */
export interface WindowSolve {
  question: string;
  typeId: number;
  difficulty: number;
  finishedAt: string; // "YYYY-MM-DD HH:MM:SS" UTC
  collection?: number | null;
}

/** A live puzzle the player has never solved. */
export interface OpenPuzzle {
  id: string;
  typeId: number;
  incubating: boolean;
  difficulty: number;
  size: SizeTag | null;
  collection?: number | null;
  /** The player has an unfinished attempt on it. */
  started?: boolean;
}

/** The player's focus collection, as mission generation sees it. */
export interface MissionFocus {
  collectionId: number;
  /** Mostly BIG/GIANT puzzles: one extra assigned puzzle a week, nothing else. */
  giant: boolean;
}

const DAY_MS = 86_400_000;
const HARD = 4;

const DAILY_TYPES = 3;
const WEEKLY_COUNT = 20;
const WEEKLY_HARD = 10;
const WEEKLY_BIG = 3;

/** Focus missions take slots from here up; the normal set stays below it. */
export const FOCUS_SLOT = 10;
const FOCUS_DAILY_TYPES = 2;
const FOCUS_WEEKLY_COUNT = 5;

/** A mission added by the focus collection: the set bonus doesn't need it. */
export function isExtraSlot(slot: number): boolean {
  return slot >= FOCUS_SLOT;
}

// --- Periods ---------------------------------------------------------------

/** Offset of `tz` from UTC at `instant`, in ms (UTC+8 -> 8h). */
function tzOffsetMs(instant: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/** A civil date is a UTC-midnight timestamp standing for that calendar day. */
function localCivilDate(instant: number, tz: string): number {
  const local = instant + tzOffsetMs(instant, tz);
  return Math.floor(local / DAY_MS) * DAY_MS;
}

/** The UTC instant of local midnight starting `civil` in `tz` (DST-safe). */
function localMidnightUtc(civil: number, tz: string): number {
  let t = civil - tzOffsetMs(civil, tz);
  const corrected = civil - tzOffsetMs(t, tz);
  if (corrected !== t) t = corrected;
  return t;
}

export interface PeriodWindow {
  period: Period;
  periodStart: string; // local date "YYYY-MM-DD"
  startUtc: number;
  endUtc: number; // exclusive
}

export function periodWindow(period: Period, now: number, tz: string): PeriodWindow {
  const today = localCivilDate(now, tz);
  let start: number;
  let end: number;
  if (period === "day") {
    start = today;
    end = today + DAY_MS;
  } else if (period === "week") {
    const mondayOffset = (new Date(today).getUTCDay() + 6) % 7;
    start = today - mondayOffset * DAY_MS;
    end = start + 7 * DAY_MS;
  } else {
    const d = new Date(today);
    start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  }
  return {
    period,
    periodStart: new Date(start).toISOString().slice(0, 10),
    startUtc: localMidnightUtc(start, tz),
    endUtc: localMidnightUtc(end, tz),
  };
}

export function toSqlDateTime(ms: number): string {
  return new Date(ms).toISOString().replace("T", " ").slice(0, 19);
}

export function sqlDateTimeToIso(s: string): string {
  return s.replace(" ", "T") + "Z";
}

// --- Generation ------------------------------------------------------------

/** k distinct random items of xs (all of them when there are fewer). */
function sample<T>(rng: () => number, xs: T[], k: number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, k);
}

/**
 * Up to k distinct types for daily missions, from the non-incubating open
 * puzzles without a BIG/GIANT size pill (those are for weekly and monthly
 * missions). Drawn without replacement with odds proportional to each type's
 * count of such puzzles, so a type with many unsolved puzzles comes up more
 * often than one with a few.
 * Types in `exclude` are never drawn.
 */
export function sampleTypesByOpenCount(
  rng: () => number,
  open: OpenPuzzle[],
  k: number,
  exclude: Iterable<number> = []
): number[] {
  const skip = new Set(exclude);
  const counts = new Map<number, number>();
  for (const p of open) {
    if (p.incubating || p.size !== null || skip.has(p.typeId)) continue;
    counts.set(p.typeId, (counts.get(p.typeId) ?? 0) + 1);
  }
  const out: number[] = [];
  while (out.length < k && counts.size > 0) {
    let total = 0;
    for (const c of counts.values()) total += c;
    let r = rng() * total;
    let pick = -1;
    for (const [typeId, c] of counts) {
      pick = typeId;
      if ((r -= c) < 0) break;
    }
    out.push(pick);
    counts.delete(pick);
  }
  return out;
}

/**
 * Up to k random puzzles of pool, each of a different type and none of a type
 * in `exclude`.
 */
function sampleDistinctTypes<T extends { typeId: number }>(
  rng: () => number,
  pool: T[],
  k: number,
  exclude: Iterable<number> = []
): T[] {
  const seen = new Set(exclude);
  const out: T[] = [];
  for (const p of sample(rng, pool, pool.length)) {
    if (out.length >= k) break;
    if (seen.has(p.typeId)) continue;
    seen.add(p.typeId);
    out.push(p);
  }
  return out;
}

/** The month's two GIANT puzzles: a nonogram and another type. */
function monthPicks(rng: () => number, open: OpenPuzzle[]): OpenPuzzle[] {
  const giants = open.filter((p) => p.size === "GIANT");
  // The nonogram slot takes the biggest nonogram left: GIANT, else BIG.
  const giantNonograms = giants.filter((p) => p.typeId === NONOGRAM);
  const nonograms = giantNonograms.length > 0
    ? giantNonograms
    : open.filter((p) => p.typeId === NONOGRAM && p.size === "BIG");
  const picks = [
    ...sample(rng, nonograms, 1),
    ...sample(rng, giants.filter((p) => p.typeId !== NONOGRAM), 1),
  ];
  // Short of one kind, another GIANT of a different type fills the slot.
  if (picks.length < 2) {
    picks.push(...sampleDistinctTypes(rng, giants, 2 - picks.length, picks.map((p) => p.typeId)));
  }
  return picks;
}

type Draft = Omit<MissionDraft, "slot">;

const assign = (p: OpenPuzzle, collectionId?: number): Draft => ({
  kind: "solve_assigned",
  params: { questionId: p.id, size: p.size ?? undefined, ...(collectionId != null ? { collectionId } : {}) },
  target: 1,
});

/** The period's normal set. */
function normalMissions(period: Period, open: OpenPuzzle[], rng: () => number): Draft[] {
  const out: Draft[] = [];
  const hard = open.filter((p) => p.difficulty >= HARD).length;
  if (period === "day") {
    for (const typeId of sampleTypesByOpenCount(rng, open, DAILY_TYPES)) {
      out.push({ kind: "solve_type", params: { typeId }, target: 1 });
    }
    if (hard > 0) out.push({ kind: "solve_hard", params: { minDifficulty: HARD }, target: 1 });
  } else if (period === "week") {
    if (open.length > 0) {
      out.push({ kind: "solve_count", params: {}, target: Math.min(WEEKLY_COUNT, open.length) });
    }
    if (hard > 0) {
      out.push({ kind: "solve_hard", params: { minDifficulty: HARD }, target: Math.min(WEEKLY_HARD, hard) });
    }
    out.push(...sampleDistinctTypes(rng, open.filter((p) => p.size === "BIG"), WEEKLY_BIG).map((p) => assign(p)));
  } else {
    out.push(...monthPicks(rng, open).map((p) => assign(p)));
  }
  return out;
}

/**
 * The missions the focus collection adds to `normal`, from its open puzzles
 * `book`: never a puzzle `normal` already assigns, and other types than its
 * type missions while the book has any.
 */
function focusMissions(
  period: Period,
  book: OpenPuzzle[],
  focus: MissionFocus,
  normal: Draft[],
  rng: () => number
): Draft[] {
  const collectionId = focus.collectionId;
  const assigned = new Set(normal.map((m) => m.params.questionId));
  // One of the pool's puzzles, one the player already started first.
  const assignOne = (pool: OpenPuzzle[]): Draft[] => {
    const free = pool.filter((p) => !assigned.has(p.id));
    const started = free.filter((p) => p.started);
    return sample(rng, started.length > 0 ? started : free, 1).map((p) => assign(p, collectionId));
  };

  if (focus.giant) return period === "week" ? assignOne(book) : [];
  if (period === "day") {
    const taken = normal.map((m) => m.params.typeId).filter((t): t is number => t !== undefined);
    const types = sampleTypesByOpenCount(rng, book, FOCUS_DAILY_TYPES, taken);
    types.push(...sampleTypesByOpenCount(rng, book, FOCUS_DAILY_TYPES - types.length, types));
    return types.map((typeId) => ({ kind: "solve_type", params: { typeId, collectionId }, target: 1 }));
  }
  if (period === "week") {
    if (book.length === 0) return [];
    return [
      { kind: "solve_count", params: { collectionId }, target: Math.min(FOCUS_WEEKLY_COUNT, book.length) },
      ...assignOne(book.filter((p) => p.size === "BIG")),
    ];
  }
  return assignOne(book.filter((p) => p.size === "GIANT"));
}

/**
 * The period's missions, in slot order; empty when nothing is left to solve.
 * A focus collection adds its own after the normal set (see the header).
 */
export function generateMissions(
  period: Period,
  open: OpenPuzzle[],
  rng: () => number = Math.random,
  focus: MissionFocus | null = null
): MissionDraft[] {
  const inFocus = (p: OpenPuzzle) => focus !== null && p.collection === focus.collectionId;
  const book = open.filter(inFocus);
  // With only BIG/GIANT puzzles left, any book is asked for like a giant one.
  if (focus && book.every((p) => p.size !== null)) focus = { ...focus, giant: true };
  // A giant book is asked for once a week only, so the normal draw skips it.
  const normal = normalMissions(period, focus?.giant ? open.filter((p) => !inFocus(p)) : open, rng);
  const extra = focus ? focusMissions(period, book, focus, normal, rng) : [];
  return [
    ...normal.map((m, i) => ({ slot: i, ...m })),
    ...extra.map((m, i) => ({ slot: FOCUS_SLOT + i, ...m })),
  ];
}

/** Kinds the player may refresh: those aimed at a specific type or puzzle. */
export const REFRESHABLE_KINDS: MissionKind[] = ["solve_type", "solve_assigned"];

/**
 * Fresh params for a refreshed mission, or null when there's nothing to swap
 * to. A type mission takes another non-incubating type with an open puzzle that
 * isn't BIG/GIANT (weighted by their count, as at generation), not one of the period's other type missions nor one already solved in the
 * window. An assigned puzzle takes another open puzzle of the same size, a
 * nonogram for a nonogram when one is left, never one already assigned this
 * period nor one of the same type as the period's other assigned puzzles
 * (`siblingTypeIds`).
 */
export function rerollMission(
  mission: { kind: MissionKind; params: MissionParams },
  siblings: { kind: MissionKind; params: MissionParams }[],
  open: OpenPuzzle[],
  opts: { currentTypeId?: number; solvedTypeIds?: Set<number>; siblingTypeIds?: Set<number> } = {},
  rng: () => number = Math.random
): MissionParams | null {
  const cid = mission.params.collectionId;
  if (mission.kind === "solve_type") {
    const taken = new Set(siblings.filter((m) => m.kind === "solve_type").map((m) => m.params.typeId));
    taken.add(mission.params.typeId);
    const exclude = [...taken, ...(opts.solvedTypeIds ?? [])].filter((t): t is number => t !== undefined);
    // A focus mission swaps within its collection.
    const pool = cid ? open.filter((p) => p.collection === cid) : open;
    const [typeId] = sampleTypesByOpenCount(rng, pool, 1, exclude);
    if (typeId === undefined) return null;
    return cid ? { typeId, collectionId: cid, refreshed: true } : { typeId, refreshed: true };
  }
  if (mission.kind === "solve_assigned" && cid) {
    // A focus puzzle swaps for another open one of the collection, any size.
    const taken = new Set(siblings.map((m) => m.params.questionId));
    taken.add(mission.params.questionId);
    const pool = open.filter((p) => p.collection === cid && !taken.has(p.id));
    const [pick] = sample(rng, pool, 1);
    return pick ? { questionId: pick.id, size: pick.size ?? undefined, collectionId: cid, refreshed: true } : null;
  }
  if (mission.kind === "solve_assigned") {
    const taken = new Set(siblings.map((m) => m.params.questionId));
    taken.add(mission.params.questionId);
    const pool = open.filter(
      (p) => p.size === mission.params.size && !taken.has(p.id) && !opts.siblingTypeIds?.has(p.typeId)
    );
    const wantNonogram = opts.currentTypeId === NONOGRAM;
    const preferred = pool.filter((p) => (p.typeId === NONOGRAM) === wantNonogram);
    const [pick] = sample(rng, preferred.length > 0 ? preferred : pool, 1);
    return pick ? { questionId: pick.id, size: pick.size!, refreshed: true } : null;
  }
  return null;
}

// --- Progress --------------------------------------------------------------

export interface MissionProgress {
  progress: number;
  completedAt: string | null; // "YYYY-MM-DD HH:MM:SS" UTC
}

/** Progress of a mission from the solves inside its window (any order). */
export function evaluateMission(
  mission: { kind: MissionKind; params: MissionParams; target: number },
  solves: WindowSolve[]
): MissionProgress {
  const sorted = [...solves].sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));
  let progress = 0;
  let completedAt: string | null = null;

  const cid = mission.params.collectionId;
  for (const s of sorted) {
    if (cid != null && s.collection !== cid) continue;
    let counts = false;
    switch (mission.kind) {
      case "solve_count":
        counts = true;
        break;
      case "solve_type":
        counts = s.typeId === mission.params.typeId;
        break;
      case "solve_hard":
        counts = s.difficulty >= (mission.params.minDifficulty ?? HARD);
        break;
      case "solve_assigned":
        counts = s.question === mission.params.questionId;
        break;
    }
    if (counts) progress++;
    if (completedAt === null && progress >= mission.target) completedAt = s.finishedAt;
  }
  return { progress: Math.min(progress, mission.target), completedAt };
}

export function describeMission(
  kind: MissionKind,
  params: MissionParams,
  target: number,
  typeLabels: Map<number, string>,
  assignedTypeId?: number,
  collectionName?: string
): string {
  const text = describeKind(kind, params, target, typeLabels, assignedTypeId);
  return params.collectionId != null && collectionName ? `${text} from ${collectionName}` : text;
}

function describeKind(
  kind: MissionKind,
  params: MissionParams,
  target: number,
  typeLabels: Map<number, string>,
  assignedTypeId?: number
): string {
  const s = target === 1 ? "" : "s";
  switch (kind) {
    case "solve_count":
      return `Solve ${target} puzzle${s}`;
    case "solve_type":
      return `Solve ${target === 1 ? "a" : target} ${typeLabels.get(params.typeId!) ?? "puzzle"}${target === 1 ? "" : " puzzles"}`;
    case "solve_hard":
      return target === 1 ? "Solve a Hard or Super-Hard puzzle" : `Solve ${target} Hard or Super-Hard puzzles`;
    case "solve_assigned": {
      const label = assignedTypeId != null ? typeLabels.get(assignedTypeId) : undefined;
      return `Solve this ${params.size ?? ""} ${label ?? "puzzle"}`.replace(/\s+/g, " ");
    }
  }
}

/**
 * An assigned mission's puzzle progress (0..1): 1 once completed, else the latest
 * snapshot's (clamped; 0 when never started). Null for the other kinds.
 */
export function assignedPuzzleProgress(
  kind: MissionKind,
  questionId: string | undefined,
  completed: boolean,
  latest: Map<string, number>
): number | null {
  if (kind !== "solve_assigned" || !questionId) return null;
  if (completed) return 1;
  return Math.min(1, Math.max(0, latest.get(questionId) ?? 0));
}

// --- DB --------------------------------------------------------------------

export interface MissionView {
  id: number;
  period: Period;
  slot: number;
  periodStart: string;
  startsAt: string; // ISO UTC
  endsAt: string; // ISO UTC
  kind: MissionKind;
  typeId: number | null;
  description: string;
  /** solve_assigned only: the puzzle to open. */
  questionId: string | null;
  questionTitle: string | null;
  size: SizeTag | null;
  progress: number;
  target: number;
  /**
   * solve_assigned only: how far the player has got on the puzzle, 0..1, from the
   * latest snapshot of any of their attempts on it (1 once completed; 0 if never
   * started), so a GIANT puzzle shows its real progress rather than 0 / 1.
   */
  puzzleProgress: number | null;
  completed: boolean;
  completedAt: string | null; // ISO UTC
  /** Drawn from the player's focus collection: only its solves count. */
  collectionId: number | null;
  collectionName: string | null;
  /** Added by the focus collection on top of the normal set; the set bonus doesn't need it. */
  extra: boolean;
  /** This mission was refreshed (the period's one refresh). */
  refreshed: boolean;
  /** The player may refresh this mission now (changeable, open, refresh unused). */
  refreshable: boolean;
  /** XP the mission earns (lib/xp.ts). */
  xp: number;
}

export const longParam = (name: string, v: number) => ({ name, value: { longValue: v } });
export const strParam = (name: string, v: string) => ({ name, value: { stringValue: v } });

export const DATETIME_FMT = "'%Y-%m-%d %H:%i:%s'";

/**
 * Editorial review set (no solution, several, or unverified): never assigned.
 * Matches the admin "flagged" listing in handlers/puzzles.ts.
 */
export const FLAGGED_STATUSES = ["multiple", "none", "unknown"];
const FLAGGED_SQL = FLAGGED_STATUSES.map((s) => `'${s}'`).join(", ");

async function loadOpenPuzzles(playerId: number): Promise<OpenPuzzle[]> {
  const result = await executeStatement(
    `SELECT pq.id, pq.puzzle_type AS type_id, pt.incubating, pq.difficulty,
            pq.width, pq.height, pq.src_collection,
            EXISTS (
              SELECT 1 FROM player_attempt pa2 WHERE pa2.question = pq.id AND pa2.player = :player
            ) AS started,
            JSON_LENGTH(pq.canon_repr, '$.subboards') AS subboards,
            JSON_LENGTH(pq.canon_repr, '$.hints') AS hint_rows
     FROM puzzle_questions pq
     JOIN puzzle_types pt ON pt.id = pq.puzzle_type
     WHERE pq.deleted_at IS NULL
       AND (pq.validation_status IS NULL OR pq.validation_status NOT IN (${FLAGGED_SQL}))
       AND NOT EXISTS (
         SELECT 1 FROM player_attempt pa
         WHERE pa.question = pq.id AND pa.player = :player AND pa.finished_at IS NOT NULL
       )`,
    [longParam("player", playerId)]
  );
  return result.records.map((r) => {
    const typeId = r.type_id as number;
    return {
      id: r.id as string,
      typeId,
      incubating: Boolean(Number(r.incubating)),
      difficulty: r.difficulty as number,
      collection: (r.src_collection as number | null) ?? null,
      // Unsolved puzzles only, so any attempt is an unfinished one.
      started: Boolean(Number(r.started)),
      size: sizeTag({
        puzzleType: typeId,
        width: (r.width as number | null) ?? null,
        height: (r.height as number | null) ?? null,
        subboards: (r.subboards as number | null) ?? null,
        hintRows: (r.hint_rows as number | null) ?? null,
      }),
    };
  });
}

/** First finish of each question the player solved in [from, to) (SQL UTC datetimes). */
async function loadWindowSolves(playerId: number, from: string, to: string): Promise<WindowSolve[]> {
  const result = await executeStatement(
    `SELECT pa.question, pq.puzzle_type AS type_id, pq.difficulty, pq.src_collection,
            DATE_FORMAT(MIN(pa.finished_at), ${DATETIME_FMT}) AS finished_at
     FROM player_attempt pa
     JOIN puzzle_questions pq ON pq.id = pa.question
     WHERE pa.player = :player AND pa.finished_at >= :from AND pa.finished_at < :to
     GROUP BY pa.question, pq.puzzle_type, pq.difficulty, pq.src_collection`,
    [longParam("player", playerId), strParam("from", from), strParam("to", to)]
  );
  return result.records.map((r) => ({
    question: r.question as string,
    typeId: r.type_id as number,
    difficulty: r.difficulty as number,
    finishedAt: r.finished_at as string,
    collection: (r.src_collection as number | null) ?? null,
  }));
}

async function selectMissions(playerId: number, windows: PeriodWindow[]) {
  const where = windows
    .map((w, i) => `(period = :p${i} AND period_start = :s${i})`)
    .join(" OR ");
  const params = windows.flatMap((w, i) => [strParam(`p${i}`, w.period), strParam(`s${i}`, w.periodStart)]);
  const result = await executeStatement(
    `SELECT id, period, slot, DATE_FORMAT(period_start, '%Y-%m-%d') AS period_start,
            DATE_FORMAT(window_start, ${DATETIME_FMT}) AS window_start,
            DATE_FORMAT(window_end, ${DATETIME_FMT}) AS window_end,
            kind, params, target,
            DATE_FORMAT(completed_at, ${DATETIME_FMT}) AS completed_at
     FROM player_mission
     WHERE player = :player AND (${where})`,
    [longParam("player", playerId), ...params]
  );
  return result.records.map((r) => ({
    id: r.id as number,
    period: r.period as Period,
    slot: r.slot as number,
    periodStart: r.period_start as string,
    windowStart: r.window_start as string,
    windowEnd: r.window_end as string,
    kind: r.kind as MissionKind,
    params: JSON.parse((r.params as string) || "{}") as MissionParams,
    target: r.target as number,
    completedAt: (r.completed_at as string | null) ?? null,
  }));
}

/**
 * The player's current day, week and month missions, generating the set of
 * any period that has none. `tz` is an IANA zone name (already validated).
 */
export async function getCurrentMissions(
  playerId: number,
  tz: string,
  now: number = Date.now()
): Promise<MissionView[]> {
  const windows = PERIODS.map((p) => periodWindow(p, now, tz));
  let rows = await selectMissions(playerId, windows);

  const missing = windows.filter((w) => !rows.some((r) => r.period === w.period));
  if (missing.length > 0) {
    const [open, focus] = await Promise.all([loadOpenPuzzles(playerId), loadMissionFocus(playerId)]);
    let inserted = false;
    for (const w of missing) {
      for (const draft of generateMissions(w.period, open, Math.random, focus)) {
        // INSERT IGNORE: a concurrent request may have generated it already.
        await executeStatement(
          `INSERT IGNORE INTO player_mission
             (player, period, period_start, slot, window_start, window_end, kind, params, target)
           VALUES (:player, :period, :periodStart, :slot, :windowStart, :windowEnd, :kind, :params, :target)`,
          [
            longParam("player", playerId),
            strParam("period", w.period),
            strParam("periodStart", w.periodStart),
            longParam("slot", draft.slot),
            strParam("windowStart", toSqlDateTime(w.startUtc)),
            strParam("windowEnd", toSqlDateTime(w.endUtc)),
            strParam("kind", draft.kind),
            strParam("params", JSON.stringify(draft.params)),
            longParam("target", draft.target),
          ]
        );
        inserted = true;
      }
    }
    if (inserted) rows = await selectMissions(playerId, windows);
  }
  if (rows.length === 0) return [];

  const from = rows.map((r) => r.windowStart).sort()[0];
  const ends = rows.map((r) => r.windowEnd).sort();
  const to = ends[ends.length - 1];
  const assignedIds = [...new Set(rows.map((r) => r.params.questionId).filter((id): id is string => !!id))];
  const collectionIds = [...new Set(rows.map((r) => r.params.collectionId).filter((id): id is number => id != null))];
  const [allSolves, typesResult, assignedResult, snapshotResult, collectionsResult] = await Promise.all([
    loadWindowSolves(playerId, from, to),
    executeStatement(`SELECT id, jp_label FROM puzzle_types`),
    assignedIds.length === 0
      ? Promise.resolve({ records: [] as Record<string, unknown>[] })
      : executeStatement(
          `SELECT id, puzzle_type, title FROM puzzle_questions WHERE id IN (${assignedIds.map((_, i) => `:q${i}`).join(", ")})`,
          assignedIds.map((id, i) => strParam(`q${i}`, id))
        ),
    // The latest snapshot's progress on each assigned puzzle, across all attempts.
    assignedIds.length === 0
      ? Promise.resolve({ records: [] as Record<string, unknown>[] })
      : executeStatement(
          `SELECT question, progress FROM (
             SELECT pa.question, s.progress,
                    ROW_NUMBER() OVER (PARTITION BY pa.question ORDER BY s.created_at DESC) AS rn
             FROM player_attempt pa
             JOIN player_attempt_snapshot s ON s.attempt = pa.id
             WHERE pa.player = :player AND pa.question IN (${assignedIds.map((_, i) => `:q${i}`).join(", ")})
           ) latest
           WHERE rn = 1`,
          [longParam("player", playerId), ...assignedIds.map((id, i) => strParam(`q${i}`, id))]
        ),
    collectionIds.length === 0
      ? Promise.resolve({ records: [] as Record<string, unknown>[] })
      : executeStatement(
          `SELECT id, name FROM puzzle_collections WHERE id IN (${collectionIds.map((_, i) => `:c${i}`).join(", ")})`,
          collectionIds.map((id, i) => longParam(`c${i}`, id))
        ),
  ]);
  const collectionNames = new Map(collectionsResult.records.map((r) => [r.id as number, r.name as string]));
  const typeLabels = new Map(typesResult.records.map((r) => [r.id as number, r.jp_label as string]));
  const assigned = new Map(
    assignedResult.records.map((r) => [
      r.id as string,
      { typeId: r.puzzle_type as number, title: (r.title as string | null) ?? null },
    ])
  );

  const latestProgress = new Map(
    snapshotResult.records.map((r) => [r.question as string, Number(r.progress) || 0])
  );

  const refreshUsed = new Set(rows.filter((r) => r.params.refreshed).map((r) => r.period));
  const views: MissionView[] = [];
  for (const r of rows) {
    const solves = allSolves.filter((s) => s.finishedAt >= r.windowStart && s.finishedAt < r.windowEnd);
    const { progress, completedAt: reachedAt } = evaluateMission(r, solves);
    let completedAt = r.completedAt;
    if (!completedAt && reachedAt) {
      completedAt = reachedAt;
      await executeStatement(
        `UPDATE player_mission SET completed_at = :completedAt WHERE id = :id AND completed_at IS NULL`,
        [strParam("completedAt", reachedAt), longParam("id", r.id)]
      );
    }
    const q = r.params.questionId ? assigned.get(r.params.questionId) : undefined;
    views.push({
      id: r.id,
      period: r.period,
      slot: r.slot,
      periodStart: r.periodStart,
      startsAt: sqlDateTimeToIso(r.windowStart),
      endsAt: sqlDateTimeToIso(r.windowEnd),
      kind: r.kind,
      typeId: r.params.typeId ?? q?.typeId ?? null,
      description: describeMission(
        r.kind,
        r.params,
        r.target,
        typeLabels,
        q?.typeId,
        r.params.collectionId != null ? collectionNames.get(r.params.collectionId) : undefined
      ),
      questionId: r.params.questionId ?? null,
      questionTitle: q?.title ?? null,
      size: r.params.size ?? null,
      progress: completedAt ? r.target : progress,
      target: r.target,
      puzzleProgress: assignedPuzzleProgress(r.kind, r.params.questionId, completedAt !== null, latestProgress),
      completed: completedAt !== null,
      completedAt: completedAt ? sqlDateTimeToIso(completedAt) : null,
      collectionId: r.params.collectionId ?? null,
      collectionName: r.params.collectionId != null ? collectionNames.get(r.params.collectionId) ?? null : null,
      extra: isExtraSlot(r.slot),
      refreshed: r.params.refreshed === true,
      refreshable: REFRESHABLE_KINDS.includes(r.kind) && completedAt === null && !refreshUsed.has(r.period),
      xp: MISSION_XP[r.period],
    });
  }
  views.sort((a, b) => PERIODS.indexOf(a.period) - PERIODS.indexOf(b.period) || a.slot - b.slot);
  return views;
}


/** A refresh the player isn't allowed; `status` is the HTTP status to answer with. */
export class MissionRefreshError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/**
 * Refresh one of the player's current missions (see the header): redraw its
 * type or puzzle in place. Returns the current missions afterwards.
 */
export async function refreshMission(
  playerId: number,
  missionId: number,
  tz: string,
  now: number = Date.now()
): Promise<MissionView[]> {
  const windows = PERIODS.map((p) => periodWindow(p, now, tz));
  const rows = await selectMissions(playerId, windows);
  const mission = rows.find((r) => r.id === missionId);
  if (!mission) throw new MissionRefreshError(404, "Not one of your current missions");
  if (!REFRESHABLE_KINDS.includes(mission.kind)) {
    throw new MissionRefreshError(400, "This mission can't be refreshed");
  }
  const siblings = rows.filter((r) => r.period === mission.period && r.id !== mission.id);
  if (mission.params.refreshed || siblings.some((r) => r.params.refreshed)) {
    throw new MissionRefreshError(409, "This period's refresh is already used");
  }
  const solves = await loadWindowSolves(playerId, mission.windowStart, mission.windowEnd);
  if (mission.completedAt || evaluateMission(mission, solves).completedAt) {
    throw new MissionRefreshError(409, "This mission is already completed");
  }

  // Types of the period's assigned puzzles: the swap keeps them all different.
  let currentTypeId: number | undefined;
  const siblingTypeIds = new Set<number>();
  const assignedIds = [mission, ...siblings].map((r) => r.params.questionId).filter((id): id is string => !!id);
  if (mission.params.questionId) {
    const q = await executeStatement(
      `SELECT id, puzzle_type FROM puzzle_questions WHERE id IN (${assignedIds.map((_, i) => `:q${i}`).join(", ")})`,
      assignedIds.map((id, i) => strParam(`q${i}`, id))
    );
    for (const r of q.records) {
      if (r.id === mission.params.questionId) currentTypeId = r.puzzle_type as number;
      else siblingTypeIds.add(r.puzzle_type as number);
    }
  }
  const params = rerollMission(mission, siblings, await loadOpenPuzzles(playerId), {
    currentTypeId,
    solvedTypeIds: new Set(solves.map((s) => s.typeId)),
    siblingTypeIds,
  });
  if (!params) throw new MissionRefreshError(409, "Nothing left to swap this mission for");

  await executeStatement(
    `UPDATE player_mission SET params = :params
     WHERE id = :id AND player = :player AND completed_at IS NULL`,
    [strParam("params", JSON.stringify(params)), longParam("id", mission.id), longParam("player", playerId)]
  );
  return getCurrentMissions(playerId, tz, now);
}
