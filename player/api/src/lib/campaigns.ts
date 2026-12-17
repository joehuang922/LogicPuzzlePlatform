import { executeStatement } from "./db";
import { SizeTag, sizeTag } from "./sizeTag";

/**
 * Focus collections (docs/collection-campaigns.md, v1). A player picks one
 * sealed collection to work through; mission generation draws from it first
 * (lib/missions.ts). Each collection the player has focused keeps one
 * player_campaign row: `active` (the focus, at most one), `paused` (focus moved
 * elsewhere; picking it again resumes it), or `completed` (every live puzzle
 * solved while it was the focus).
 *
 * Progress is never stored: it's counted from player_attempt like missions.
 * A finished focus is marked completed the next time it's read.
 */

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
              EXISTS (
                SELECT 1 FROM player_attempt pa
                WHERE pa.question = pq.id AND pa.player = :player AND pa.finished_at IS NOT NULL
              ) AS solved
       FROM puzzle_questions pq
       WHERE pq.src_collection = :id AND pq.deleted_at IS NULL`,
      [longParam("id", collectionId), longParam("player", playerId)]
    ),
  ]);
  if (collection.records.length === 0) return null;
  const c = collection.records[0];
  const sizes = puzzles.records.map((r) =>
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
    solved: puzzles.records.filter((r) => bool(r.solved)).length,
    total: puzzles.records.length,
    giant: isGiantBook(sizes),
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
