import { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { executeStatement } from "../lib/db";
import { profileAchievements } from "../lib/achievements";
import { isValidTimeZone } from "../lib/history";
import { getPlayerXp, SET_BONUS_XP } from "../lib/xp";
import { getCurrentMissions, MissionRefreshError, refreshMission } from "../lib/missions";
import { FocusError, getFocus, loadBookshelf, setFocus } from "../lib/campaigns";

function toCamelCase(str: string): string {
  return str.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
}

function mapRecord(record: Record<string, unknown>): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    mapped[toCamelCase(key)] = value;
  }
  return mapped;
}

function response(statusCode: number, body: unknown): APIGatewayProxyResult {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    },
    body: JSON.stringify(body),
  };
}

async function getProfile(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const playerId = event.queryStringParameters?.player;
  if (!playerId) {
    return response(400, { error: "player query param required" });
  }

  const playerResult = await executeStatement(
    `SELECT id, name FROM player_account WHERE id = :id`,
    [{ name: "id", value: { longValue: Number(playerId) } }]
  );

  if (playerResult.records.length === 0) {
    return response(404, { error: "Player not found" });
  }

  const player = mapRecord(playerResult.records[0]);

  const questionStatsResult = await executeStatement(
    `SELECT
       pt.id AS type_id,
       pt.name AS type_name,
       pt.jp_label AS type_jp_label,
       COUNT(DISTINCT pq.id) AS total,
       COUNT(DISTINCT CASE
         WHEN EXISTS (
           SELECT 1 FROM player_attempt pa
           WHERE pa.question = pq.id AND pa.player = :player AND pa.finished_at IS NOT NULL
         ) THEN pq.id
       END) AS solved,
       COUNT(DISTINCT CASE
         WHEN EXISTS (
           SELECT 1 FROM player_attempt pa2
           WHERE pa2.question = pq.id AND pa2.player = :player
         ) AND NOT EXISTS (
           SELECT 1 FROM player_attempt pa3
           WHERE pa3.question = pq.id AND pa3.player = :player AND pa3.finished_at IS NOT NULL
         ) THEN pq.id
       END) AS tried
     FROM puzzle_types pt
     LEFT JOIN puzzle_questions pq ON pq.puzzle_type = pt.id
     GROUP BY pt.id, pt.name, pt.jp_label
     ORDER BY pt.name`,
    [{ name: "player", value: { longValue: Number(playerId) } }]
  );

  const questionStats = questionStatsResult.records.map(mapRecord);

  const collectionStatsResult = await executeStatement(
    `SELECT
       pc.id AS collection_id,
       pc.name AS collection_name,
       pt.id AS type_id,
       pt.name AS type_name,
       pt.jp_label AS type_jp_label,
       COUNT(DISTINCT pq.id) AS total,
       COUNT(DISTINCT CASE WHEN pa.finished_at IS NOT NULL THEN pq.id END) AS solved
     FROM puzzle_collections pc
     JOIN puzzle_questions pq ON pq.src_collection = pc.id
     JOIN puzzle_types pt ON pq.puzzle_type = pt.id
     LEFT JOIN player_attempt pa ON pa.question = pq.id AND pa.player = :player AND pa.finished_at IS NOT NULL
     GROUP BY pc.id, pc.name, pt.id, pt.name, pt.jp_label
     ORDER BY pc.name, pt.name`,
    [{ name: "player", value: { longValue: Number(playerId) } }]
  );

  const collectionRows = collectionStatsResult.records.map(mapRecord);

  const [{ achievements, achievementSeries }, bookshelf] = await Promise.all([
    profileAchievements(Number(playerId)),
    loadBookshelf(Number(playerId)),
  ]);

  return response(200, {
    player,
    questionStats,
    collectionStats: collectionRows,
    achievements,
    achievementSeries,
    bookshelf,
  });
}

/**
 * GET /profile/missions?player={id}&tz={IANA zone}: the current day, week and
 * month missions, generating any the player doesn't have yet. tz falls back
 * to UTC when missing or unknown.
 */
async function getMissions(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const playerId = Number(event.queryStringParameters?.player);
  if (!Number.isInteger(playerId) || playerId <= 0) {
    return response(400, { error: "player query param required" });
  }
  const tzParam = event.queryStringParameters?.tz ?? "UTC";
  const tz = isValidTimeZone(tzParam) ? tzParam : "UTC";
  const missions = await getCurrentMissions(playerId, tz);
  return response(200, { missions, setBonusXp: SET_BONUS_XP });
}

/**
 * GET /profile/xp?player={id}: total XP, overall level and per-type mastery.
 * Counted from solves and missions on every call (lib/xp.ts).
 */
async function getXp(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const playerId = Number(event.queryStringParameters?.player);
  if (!Number.isInteger(playerId) || playerId <= 0) {
    return response(400, { error: "player query param required" });
  }
  return response(200, await getPlayerXp(playerId));
}

/**
 * POST /profile/missions/refresh {player, missionId, tz}: swap one changeable
 * mission (a type or an assigned puzzle) for another, once per period. Answers
 * with the current missions.
 */
async function postRefreshMission(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  let body: { player?: unknown; missionId?: unknown; tz?: unknown };
  try {
    body = JSON.parse(event.body ?? "{}");
  } catch {
    return response(400, { error: "Invalid JSON body" });
  }
  const playerId = Number(body.player);
  const missionId = Number(body.missionId);
  if (!Number.isInteger(playerId) || playerId <= 0 || !Number.isInteger(missionId) || missionId <= 0) {
    return response(400, { error: "player and missionId required" });
  }
  const tz = typeof body.tz === "string" && isValidTimeZone(body.tz) ? body.tz : "UTC";
  try {
    const missions = await refreshMission(playerId, missionId, tz);
    return response(200, { missions, setBonusXp: SET_BONUS_XP });
  } catch (err) {
    if (err instanceof MissionRefreshError) return response(err.status, { error: err.message });
    throw err;
  }
}

/** GET /profile/focus?player={id}: the player's focus collection, or null. */
async function getFocusRoute(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const playerId = Number(event.queryStringParameters?.player);
  if (!Number.isInteger(playerId) || playerId <= 0) {
    return response(400, { error: "player query param required" });
  }
  return response(200, { focus: await getFocus(playerId) });
}

/**
 * PUT /profile/focus {player, collectionId}: make a sealed collection the
 * focus (pausing the current one); collectionId null clears it. Answers with
 * the new focus.
 */
async function putFocus(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  let body: { player?: unknown; collectionId?: unknown };
  try {
    body = JSON.parse(event.body ?? "{}");
  } catch {
    return response(400, { error: "Invalid JSON body" });
  }
  const playerId = Number(body.player);
  const collectionId = body.collectionId === null ? null : Number(body.collectionId);
  if (!Number.isInteger(playerId) || playerId <= 0 || (collectionId !== null && !(Number.isInteger(collectionId) && collectionId > 0))) {
    return response(400, { error: "player and collectionId (or null) required" });
  }
  try {
    return response(200, { focus: await setFocus(playerId, collectionId) });
  } catch (err) {
    if (err instanceof FocusError) return response(err.status, { error: err.message });
    throw err;
  }
}

export async function handler(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  if (event.httpMethod === "GET" && event.resource === "/profile/missions") {
    return getMissions(event);
  }
  if (event.httpMethod === "POST" && event.resource === "/profile/missions/refresh") {
    return postRefreshMission(event);
  }
  if (event.httpMethod === "GET" && event.resource === "/profile/focus") {
    return getFocusRoute(event);
  }
  if (event.httpMethod === "PUT" && event.resource === "/profile/focus") {
    return putFocus(event);
  }
  if (event.httpMethod === "GET" && event.resource === "/profile/xp") {
    return getXp(event);
  }
  if (event.httpMethod === "GET") {
    return getProfile(event);
  }
  return response(405, { error: "Method not allowed" });
}
