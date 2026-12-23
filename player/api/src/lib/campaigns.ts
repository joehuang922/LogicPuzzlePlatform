import { executeStatement } from "./db";
import { SizeTag, sizeTag } from "./sizeTag";
import { solveXp } from "./solveXp";

/**
 * Focus collections (docs/collection-campaigns.md, v1). A player picks one
 * sealed collection to work through; mission generation adds missions from it
 * to the normal set (lib/missions.ts). Each collection the player has focused keeps one
 * player_campaign row: `active` (the focus, at most one), `paused` (focus moved
 * elsewhere; picking it again resumes it), or `completed` (every live puzzle
 * solved while it was the focus).
 *
 * Progress is never stored: it's counted from player_attempt like missions.
 * A finished focus is marked completed the next time it's read.
 *
 * Milestones: reaching 25 / 50 / 75 / 100% of a campaign's book pays XP, a
 * share of the book's total solve XP (so a giant book pays like a long one).
 * Only milestones above where the campaign started pay: focusing a book
 * that's already 60% done pays 75% and 100%. A paused campaign still pays
 * when its milestone is reached. Counted, never stored, like all XP.
 */

/** Quarter milestones: the share of the book's solve XP each pays. */
export const MILESTONES = [
  { percent: 25, share: 0.05 },
  { percent: 50, share: 0.05 },
  { percent: 75, share: 0.05 },
  { percent: 100, share: 0.15 },
];

/** A campaign as XP counts it: its book and how far the player has got. */
export interface CampaignRecord {
  /** Live puzzles in the book, and the sum of their solve XP. */
  total: number;
  bookXp: number;
  /** Solved when the campaign started, and now. */
  startSolved: number;
  solved: number;
}

export interface MilestoneView {
  percent: number;
  /** Puzzles solved to reach it. */
  count: number;
  /** XP it pays; 0 when it was already passed when the campaign started. */
  xp: number;
  reached: boolean;
  beforeFocus: boolean;
}

export function milestonesFor(c: CampaignRecord): MilestoneView[] {
  return MILESTONES.map((m) => {
    const count = Math.ceil((c.total * m.percent) / 100);
    const beforeFocus = count <= c.startSolved;
    return {
      percent: m.percent,
      count,
      xp: beforeFocus ? 0 : Math.round(c.bookXp * m.share),
      reached: c.total > 0 && c.solved >= count,
      beforeFocus,
    };
  });
}

/** XP a campaign's reached milestones pay. */
export function milestoneXp(c: CampaignRecord): number {
  return milestonesFor(c).reduce((sum, m) => sum + (m.reached ? m.xp : 0), 0);
}

/** A campaign with when each book puzzle was first solved, for XP at any moment. */
export interface CampaignBook {
  total: number;
  bookXp: number;
  startSolved: number;
  /** First finish of each solved live puzzle ("YYYY-MM-DD HH:MM:SS" UTC). */
  firstFinishes: string[];
  /** For campaign cosmetics: the book's publisher, whether it's a giant book, and
   *  whether the campaign is active or completed (a paused one earns no cosmetics). */
  publisherId?: number | null;
  giant?: boolean;
  inFocus?: boolean;
}

/** A book finished while it was the focus: what campaign cosmetics count. */
export interface FinishedCampaign {
  publisherId: number | null;
  giant: boolean;
}

/**
 * The campaigns finished in focus before `cut` (null: now): every live puzzle
 * solved, the last one before the cut, while the campaign wasn't paused. A book
 * finished after the player moved their focus elsewhere doesn't count.
 */
export function finishedCampaignsAt(books: CampaignBook[], cut: string | null): FinishedCampaign[] {
  return books
    .filter((b) => b.inFocus && b.total > 0 && b.firstFinishes.length >= b.total)
    .filter((b) => cut === null || b.firstFinishes.every((f) => f < cut))
    .map((b) => ({ publisherId: b.publisherId ?? null, giant: b.giant ?? false }));
}

/** The campaigns as they stood before `cut` (null: now). */
export function campaignRecordsAt(books: CampaignBook[], cut: string | null): CampaignRecord[] {
  return books.map((b) => ({
    total: b.total,
    bookXp: b.bookXp,
    startSolved: b.startSolved,
    solved: cut === null ? b.firstFinishes.length : b.firstFinishes.filter((f) => f < cut).length,
  }));
}

const DAY_MS = 86_400_000;

/**
 * When the book would be finished at the pace since the campaign started
 * ("YYYY-MM-DD"), or null when it's too early to tell (under 2 solves or 3
 * days in), done, or more than three years away.
 */
export function projectFinish(now: number, startedAt: number, solvedSinceStart: number, remaining: number): string | null {
  const days = (now - startedAt) / DAY_MS;
  if (remaining <= 0 || solvedSinceStart < 2 || days < 3) return null;
  const daysLeft = remaining / (solvedSinceStart / days);
  if (daysLeft > 3 * 365) return null;
  return new Date(now + daysLeft * DAY_MS).toISOString().slice(0, 10);
}

export type CampaignStatus = "active" | "paused" | "completed";

export interface FocusView {
  collectionId: number;
  name: string;
  coverSrc: string | null;
  publisher: string | null;
  status: CampaignStatus;
  startedAt: string; // ISO UTC
  completedAt: string | null; // ISO UTC
  /** Live puzzles solved, of the live total. */
  solved: number;
  total: number;
  /** Solved when the campaign started: earlier solves count, this tells them apart. */
  solvedAtStart: number;
  /** Mostly BIG/GIANT puzzles: missions ask for one puzzle a week. */
  giant: boolean;
  /** Puzzles first solved since the campaign started. */
  solvedSinceStart: number;
  /** At the pace since it started ("YYYY-MM-DD"); null when too early to tell. */
  projectedFinish: string | null;
  /** The book's total solve XP, and its quarter milestones. */
  bookXp: number;
  milestones: MilestoneView[];
}

/** A giant book: at least half of its live puzzles carry a BIG/GIANT size pill. */
export function isGiantBook(sizes: (SizeTag | null)[]): boolean {
  if (sizes.length === 0) return false;
  return sizes.filter((s) => s !== null).length * 2 >= sizes.length;
}

/** A focus change the player isn't allowed; `status` is the HTTP status. */
export class FocusError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const longParam = (name: string, v: number) => ({ name, value: { longValue: v } });
const strParam = (name: string, v: string) => ({ name, value: { stringValue: v } });
const DATETIME_FMT = "'%Y-%m-%d %H:%i:%s'";
const toIso = (s: string | null) => (s ? s.replace(" ", "T") + "Z" : null);
const bool = (v: unknown) => Boolean(Number(v));

interface CollectionState {
  name: string;
  coverSrc: string | null;
  publisher: string | null;
  sealed: boolean;
  solved: number;
  total: number;
  giant: boolean;
  bookXp: number;
  /** First finish of each solved live puzzle ("YYYY-MM-DD HH:MM:SS" UTC). */
  firstFinishes: string[];
}

/** A collection's live puzzles, as solved by the player; null when it doesn't exist. */
async function loadCollectionState(playerId: number, collectionId: number): Promise<CollectionState | null> {
  const [collection, puzzles] = await Promise.all([
    executeStatement(
      `SELECT pc.name, pc.cover_src, pc.sealed, pp.name AS publisher
       FROM puzzle_collections pc
       LEFT JOIN puzzle_publishers pp ON pp.id = pc.publisher_id
       WHERE pc.id = :id`,
      [longParam("id", collectionId)]
    ),
    executeStatement(
      `SELECT pq.puzzle_type, pq.width, pq.height,
              JSON_LENGTH(pq.canon_repr, '$.subboards') AS subboards,
              JSON_LENGTH(pq.canon_repr, '$.hints') AS hint_rows,
              pq.difficulty,
              (SELECT DATE_FORMAT(MIN(pa.finished_at), ${DATETIME_FMT}) FROM player_attempt pa
                WHERE pa.question = pq.id AND pa.player = :player AND pa.finished_at IS NOT NULL
              ) AS first_finished_at
       FROM puzzle_questions pq
       WHERE pq.src_collection = :id AND pq.deleted_at IS NULL`,
      [longParam("id", collectionId), longParam("player", playerId)]
    ),
  ]);
  if (collection.records.length === 0) return null;
  const c = collection.records[0];
  const firstFinishes = puzzles.records
    .map((r) => (r.first_finished_at as string | null) ?? null)
    .filter((f): f is string => f !== null)
    .sort();
  const sizes: (SizeTag | null)[] = puzzles.records.map((r) =>
    sizeTag({
      puzzleType: r.puzzle_type as number,
      width: (r.width as number | null) ?? null,
      height: (r.height as number | null) ?? null,
      subboards: (r.subboards as number | null) ?? null,
      hintRows: (r.hint_rows as number | null) ?? null,
    })
  );
  return {
    name: c.name as string,
    coverSrc: (c.cover_src as string | null) ?? null,
    publisher: (c.publisher as string | null) ?? null,
    sealed: bool(c.sealed),
    solved: firstFinishes.length,
    total: puzzles.records.length,
    giant: isGiantBook(sizes),
    bookXp: puzzles.records.reduce((sum, r, i) => sum + solveXp(r.difficulty as number, sizes[i]), 0),
    firstFinishes,
  };
}

interface CampaignRow {
  collectionId: number;
  status: CampaignStatus;
  startedAt: string;
  completedAt: string | null;
  solvedAtStart: number;
}

async function activeCampaign(playerId: number): Promise<CampaignRow | null> {
  const result = await executeStatement(
    `SELECT collection, status, solved_at_start,
            DATE_FORMAT(started_at, ${DATETIME_FMT}) AS started_at,
            DATE_FORMAT(completed_at, ${DATETIME_FMT}) AS completed_at
     FROM player_campaign WHERE player = :player AND status = 'active'
     ORDER BY started_at DESC LIMIT 1`,
    [longParam("player", playerId)]
  );
  if (result.records.length === 0) return null;
  const r = result.records[0];
  return {
    collectionId: r.collection as number,
    status: r.status as CampaignStatus,
    startedAt: r.started_at as string,
    completedAt: (r.completed_at as string | null) ?? null,
    solvedAtStart: r.solved_at_start as number,
  };
}

/** Mark the focus completed, at the finish time of its last solve. */
async function completeCampaign(playerId: number, collectionId: number): Promise<string> {
  const last = await executeStatement(
    `SELECT DATE_FORMAT(MAX(pa.finished_at), ${DATETIME_FMT}) AS at
     FROM player_attempt pa
     JOIN puzzle_questions pq ON pq.id = pa.question
     WHERE pa.player = :player AND pq.src_collection = :id AND pq.deleted_at IS NULL`,
    [longParam("player", playerId), longParam("id", collectionId)]
  );
  const at = (last.records[0]?.at as string | null) ?? new Date().toISOString().replace("T", " ").slice(0, 19);
  await executeStatement(
    `UPDATE player_campaign SET status = 'completed', completed_at = :at
     WHERE player = :player AND collection = :id AND status = 'active'`,
    [strParam("at", at), longParam("player", playerId), longParam("id", collectionId)]
  );
  return at;
}

/**
 * The player's focus, or null when they have none. A focus whose every live
 * puzzle is solved is marked completed here and returned once as completed;
 * after that the player has no focus until they pick another.
 */
export async function getFocus(playerId: number): Promise<FocusView | null> {
  const row = await activeCampaign(playerId);
  if (!row) return null;
  const state = await loadCollectionState(playerId, row.collectionId);
  if (!state) return null;
  let status = row.status;
  let completedAt = row.completedAt;
  if (state.total > 0 && state.solved >= state.total) {
    completedAt = await completeCampaign(playerId, row.collectionId);
    status = "completed";
  }
  const solvedSinceStart = state.firstFinishes.filter((f) => f >= row.startedAt).length;
  const startedMs = Date.parse(toIso(row.startedAt)!);
  return {
    collectionId: row.collectionId,
    name: state.name,
    coverSrc: state.coverSrc,
    publisher: state.publisher,
    status,
    startedAt: toIso(row.startedAt)!,
    completedAt: toIso(completedAt),
    solved: state.solved,
    total: state.total,
    solvedAtStart: row.solvedAtStart,
    giant: state.giant,
    solvedSinceStart,
    projectedFinish: projectFinish(Date.now(), startedMs, solvedSinceStart, state.total - state.solved),
    bookXp: state.bookXp,
    milestones: milestonesFor({
      total: state.total,
      bookXp: state.bookXp,
      startSolved: row.solvedAtStart,
      solved: state.solved,
    }),
  };
}

/** The focus as mission generation needs it; null when none or finished. */
export async function loadMissionFocus(playerId: number) {
  const focus = await getFocus(playerId);
  if (!focus || focus.status !== "active") return null;
  return { collectionId: focus.collectionId, giant: focus.giant };
}

/**
 * Make a sealed collection the player's focus, pausing the current one; a
 * collection focused before resumes its campaign. `collectionId` null clears
 * the focus (pauses it). New focus missions start with the next day, week and
 * month: missions already drawn stay as they are.
 */
export async function setFocus(playerId: number, collectionId: number | null): Promise<FocusView | null> {
  // Settle the current focus first: one finished but not yet marked completed
  // must not be paused below, or it would lose its campaign cosmetics.
  await getFocus(playerId);
  const current = await activeCampaign(playerId);
  if (collectionId !== null && current?.collectionId === collectionId) return getFocus(playerId);

  let state: CollectionState | null = null;
  if (collectionId !== null) {
    state = await loadCollectionState(playerId, collectionId);
    if (!state) throw new FocusError(404, "Collection not found");
    if (!state.sealed) throw new FocusError(400, "Only a sealed collection can be your focus");
    if (state.total === 0) throw new FocusError(400, "This collection has no puzzles");
    if (state.solved >= state.total) throw new FocusError(409, "You've already solved every puzzle in it");
    const done = await executeStatement(
      `SELECT 1 FROM player_campaign WHERE player = :player AND collection = :id AND status = 'completed'`,
      [longParam("player", playerId), longParam("id", collectionId)]
    );
    if (done.records.length > 0) throw new FocusError(409, "You've already completed this collection");
  }

  await executeStatement(
    `UPDATE player_campaign SET status = 'paused' WHERE player = :player AND status = 'active'`,
    [longParam("player", playerId)]
  );
  if (collectionId === null || !state) return null;

  await executeStatement(
    `INSERT INTO player_campaign (player, collection, status, started_at, solved_at_start)
     VALUES (:player, :id, 'active', UTC_TIMESTAMP(), :solved)
     ON DUPLICATE KEY UPDATE status = 'active'`,
    [longParam("player", playerId), longParam("id", collectionId), longParam("solved", state.solved)]
  );
  return getFocus(playerId);
}

/** Every campaign the player has started (any status), as XP counts them. */
export async function loadCampaignBooks(playerId: number): Promise<CampaignBook[]> {
  const result = await executeStatement(
    `SELECT c.collection, c.solved_at_start, c.status, pc.publisher_id, pq.puzzle_type, pq.difficulty, pq.width, pq.height,
            JSON_LENGTH(pq.canon_repr, '$.subboards') AS subboards,
            JSON_LENGTH(pq.canon_repr, '$.hints') AS hint_rows,
            DATE_FORMAT(f.first_finished_at, ${DATETIME_FMT}) AS first_finished_at
     FROM player_campaign c
     JOIN puzzle_collections pc ON pc.id = c.collection
     JOIN puzzle_questions pq ON pq.src_collection = c.collection AND pq.deleted_at IS NULL
     LEFT JOIN (
       SELECT question, MIN(finished_at) AS first_finished_at
       FROM player_attempt
       WHERE player = :player AND finished_at IS NOT NULL
       GROUP BY question
     ) f ON f.question = pq.id
     WHERE c.player = :player`,
    [longParam("player", playerId)]
  );
  const books = new Map<number, CampaignBook>();
  const sizes = new Map<number, (SizeTag | null)[]>();
  for (const r of result.records) {
    const id = r.collection as number;
    const book = books.get(id) ?? {
      total: 0,
      bookXp: 0,
      startSolved: r.solved_at_start as number,
      firstFinishes: [],
      publisherId: (r.publisher_id as number | null) ?? null,
      inFocus: r.status !== "paused",
    };
    const size = sizeTag({
      puzzleType: r.puzzle_type as number,
      width: (r.width as number | null) ?? null,
      height: (r.height as number | null) ?? null,
      subboards: (r.subboards as number | null) ?? null,
      hintRows: (r.hint_rows as number | null) ?? null,
    });
    book.total++;
    book.bookXp += solveXp(r.difficulty as number, size);
    const f = (r.first_finished_at as string | null) ?? null;
    if (f) book.firstFinishes.push(f);
    books.set(id, book);
    sizes.set(id, [...(sizes.get(id) ?? []), size]);
  }
  for (const [id, book] of books) book.giant = isGiantBook(sizes.get(id) ?? []);
  return [...books.values()];
}

/** A sealed collection on the profile's bookshelf. */
export interface ShelfBook {
  collectionId: number;
  name: string;
  coverSrc: string | null;
  publisher: string | null;
  solved: number;
  total: number;
  /** Every live puzzle solved, whenever (past completions count). */
  finished: boolean;
  /** The player's focus now. */
  focus: boolean;
  /** Finished while it was the focus. */
  campaignCompleted: boolean;
}

/** Every sealed collection with live puzzles, by publisher and publish date. */
export async function loadBookshelf(playerId: number): Promise<ShelfBook[]> {
  const result = await executeStatement(
    `SELECT pc.id, pc.name, pc.cover_src, pp.name AS publisher,
            COUNT(pq.id) AS total, COUNT(f.question) AS solved, MAX(c.status) AS campaign_status
     FROM puzzle_collections pc
     LEFT JOIN puzzle_publishers pp ON pp.id = pc.publisher_id
     JOIN puzzle_questions pq ON pq.src_collection = pc.id AND pq.deleted_at IS NULL
     LEFT JOIN (
       SELECT DISTINCT question FROM player_attempt
       WHERE player = :player AND finished_at IS NOT NULL
     ) f ON f.question = pq.id
     LEFT JOIN player_campaign c ON c.player = :player AND c.collection = pc.id
     WHERE pc.sealed
     GROUP BY pc.id, pc.name, pc.cover_src, pp.name, pc.publish_at
     ORDER BY pp.name IS NULL, pp.name, pc.publish_at IS NULL, pc.publish_at, pc.name`,
    [longParam("player", playerId)]
  );
  return result.records.map((r) => {
    const total = Number(r.total);
    const solved = Number(r.solved);
    const status = (r.campaign_status as string | null) ?? null;
    const finished = total > 0 && solved >= total;
    return {
      collectionId: r.id as number,
      name: r.name as string,
      coverSrc: (r.cover_src as string | null) ?? null,
      publisher: (r.publisher as string | null) ?? null,
      solved,
      total,
      finished,
      focus: status === "active" && !finished,
      // A focus finished but not yet marked (getFocus marks it) counts as completed too.
      campaignCompleted: status === "completed" || (status === "active" && finished),
    };
  });
}
