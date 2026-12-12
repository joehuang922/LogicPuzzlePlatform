import { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { v4 as uuidv4 } from "uuid";
import { executeStatement } from "../lib/db";
import { evaluateAndUnlock } from "../lib/achievements";
import { solveXpForAttempts } from "../lib/xp";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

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

async function createAttempt(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  if (!event.body) return response(400, { error: "Missing request body" });

  const body = JSON.parse(event.body);
  if (!body.player || !body.question) {
    return response(400, { error: "player and question are required" });
  }

  // The offline-capable client generates its own UUIDs so an attempt can be
  // created without a network round trip, then replayed on sync. Accept a
  // client-supplied id (validated) and fall back to a server id for the web
  // client, which omits it. Inserts are INSERT IGNORE so a replay is a no-op.
  const attemptId = isUuid(body.attemptId) ? body.attemptId : uuidv4();

  await executeStatement(
    `INSERT IGNORE INTO player_attempt (id, player, question) VALUES (:id, :player, :question)`,
    [
      { name: "id", value: { stringValue: attemptId } },
      { name: "player", value: { longValue: body.player } },
      { name: "question", value: { stringValue: body.question } },
    ]
  );

  const snapshotId = isUuid(body.snapshotId) ? body.snapshotId : uuidv4();
  const initialAnswer = body.initialAnswer
    ? JSON.stringify(body.initialAnswer)
    : "{}";

  await executeStatement(
    `INSERT IGNORE INTO player_attempt_snapshot (id, attempt, current_answer, progress, elapsed_seconds, finished)
     VALUES (:id, :attempt, :currentAnswer, 0, 0, FALSE)`,
    [
      { name: "id", value: { stringValue: snapshotId } },
      { name: "attempt", value: { stringValue: attemptId } },
      { name: "currentAnswer", value: { stringValue: initialAnswer } },
    ]
  );

  return response(201, { attemptId, snapshotId });
}

async function listAttempts(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const player = event.queryStringParameters?.player;
  const question = event.queryStringParameters?.question;
  const questions = event.queryStringParameters?.questions;

  if (!player) {
    return response(400, { error: "player query param required" });
  }

  if (questions) {
    const ids = questions.split(",").filter(Boolean);
    if (ids.length === 0) return response(200, { solvedQuestions: [], attemptedQuestions: [] });
    const placeholders = ids.map((_, i) => `:q${i}`).join(",");
    const params = [
      { name: "player", value: { longValue: Number(player) } },
      ...ids.map((id, i) => ({ name: `q${i}`, value: { stringValue: id } })),
    ];
    const solvedResult = await executeStatement(
      `SELECT DISTINCT question FROM player_attempt
       WHERE player = :player AND finished_at IS NOT NULL
         AND question IN (${placeholders})`,
      params
    );
    const solvedQuestions = solvedResult.records.map((r) => r.question as string);
    const attemptedResult = await executeStatement(
      `SELECT DISTINCT question FROM player_attempt
       WHERE player = :player AND finished_at IS NULL
         AND question IN (${placeholders})`,
      params
    );
    const attemptedQuestions = attemptedResult.records.map((r) => r.question as string)
      .filter((q) => !solvedQuestions.includes(q));
    return response(200, { solvedQuestions, attemptedQuestions });
  }

  const collectionProgress = event.queryStringParameters?.collectionProgress;
  if (collectionProgress) {
    const collectionIds = collectionProgress.split(",").map(Number).filter((n) => !isNaN(n));
    if (collectionIds.length === 0) return response(200, { collectionProgress: [] });
    const placeholders = collectionIds.map((_, i) => `:c${i}`).join(",");
    // Id 0 is the default collection: puzzles with no collection.
    const noneFilter = collectionIds.includes(0)
      ? " OR (pq.src_collection IS NULL AND pq.deleted_at IS NULL)"
      : "";
    const params = [
      { name: "player", value: { longValue: Number(player) } },
      ...collectionIds.map((id, i) => ({ name: `c${i}`, value: { longValue: id } })),
    ];
    const result = await executeStatement(
      `SELECT COALESCE(pq.src_collection, 0) AS collection_id,
              COUNT(DISTINCT pq.id) AS total,
              COUNT(DISTINCT CASE WHEN pa.finished_at IS NOT NULL THEN pq.id END) AS solved
       FROM puzzle_questions pq
       LEFT JOIN player_attempt pa ON pa.question = pq.id AND pa.player = :player
       WHERE pq.src_collection IN (${placeholders})${noneFilter}
       GROUP BY COALESCE(pq.src_collection, 0)`,
      params
    );
    const progress = result.records.map((r) => ({
      collectionId: r.collection_id as number,
      total: r.total as number,
      solved: r.solved as number,
    }));
    return response(200, { collectionProgress: progress });
  }

  if (!question) {
    return response(400, { error: "question or questions query param required" });
  }

  const finished = event.queryStringParameters?.finished;
  const finishedFilter = finished === "true"
    ? "AND pa.finished_at IS NOT NULL"
    : "AND pa.finished_at IS NULL";

  const result = await executeStatement(
    `SELECT pa.id, pa.created_at,
            s.progress AS latest_progress,
            s.elapsed_seconds AS latest_elapsed_seconds
     FROM player_attempt pa
     LEFT JOIN (
       SELECT attempt, progress, elapsed_seconds,
              ROW_NUMBER() OVER (PARTITION BY attempt ORDER BY created_at DESC) AS rn
       FROM player_attempt_snapshot
     ) s ON s.attempt = pa.id AND s.rn = 1
     WHERE pa.player = :player
       AND pa.question = :question
       ${finishedFilter}
     ORDER BY pa.created_at DESC`,
    [
      { name: "player", value: { longValue: Number(player) } },
      { name: "question", value: { stringValue: question } },
    ]
  );

  return response(200, { attempts: result.records.map(mapRecord) });
}

async function getAttemptSnapshot(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const attemptId = event.pathParameters?.id;
  if (!attemptId) return response(400, { error: "Missing attempt id" });

  const result = await executeStatement(
    `SELECT * FROM player_attempt_snapshot
     WHERE attempt = :attempt
     ORDER BY created_at DESC
     LIMIT 1`,
    [{ name: "attempt", value: { stringValue: attemptId } }]
  );

  if (result.records.length === 0) {
    return response(404, { error: "No snapshot found for this attempt" });
  }

  return response(200, { snapshot: mapRecord(result.records[0]) });
}

async function listAttemptSnapshots(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const attemptId = event.pathParameters?.id;
  if (!attemptId) return response(400, { error: "Missing attempt id" });

  const result = await executeStatement(
    `SELECT id, progress, elapsed_seconds, created_at
     FROM player_attempt_snapshot
     WHERE attempt = :attempt
     ORDER BY created_at DESC`,
    [{ name: "attempt", value: { stringValue: attemptId } }]
  );

  return response(200, { snapshots: result.records.map(mapRecord) });
}

async function getSnapshotById(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const snapshotId = event.queryStringParameters?.snapshotId;
  if (!snapshotId) return response(400, { error: "snapshotId query param required" });

  const result = await executeStatement(
    `SELECT * FROM player_attempt_snapshot WHERE id = :id`,
    [{ name: "id", value: { stringValue: snapshotId } }]
  );

  if (result.records.length === 0) {
    return response(404, { error: "Snapshot not found" });
  }

  return response(200, { snapshot: mapRecord(result.records[0]) });
}

async function saveSnapshot(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const attemptId = event.pathParameters?.id;
  if (!attemptId) return response(400, { error: "Missing attempt id" });
  if (!event.body) return response(400, { error: "Missing request body" });

  const body = JSON.parse(event.body);
  if (!body.currentAnswer || body.progress == null || body.elapsedSeconds == null) {
    return response(400, {
      error: "currentAnswer, progress, and elapsedSeconds are required",
    });
  }

  // Accept a client-generated snapshot id so an offline save can be replayed
  // idempotently on sync; the web client omits it and gets a server id.
  const snapshotId = isUuid(body.snapshotId) ? body.snapshotId : uuidv4();

  await executeStatement(
    `INSERT IGNORE INTO player_attempt_snapshot (id, attempt, current_answer, progress, elapsed_seconds, finished)
     VALUES (:id, :attempt, :currentAnswer, :progress, :elapsedSeconds, :finished)`,
    [
      { name: "id", value: { stringValue: snapshotId } },
      { name: "attempt", value: { stringValue: attemptId } },
      { name: "currentAnswer", value: { stringValue: JSON.stringify(body.currentAnswer) } },
      { name: "progress", value: { doubleValue: body.progress } },
      { name: "elapsedSeconds", value: { longValue: body.elapsedSeconds } },
      { name: "finished", value: { booleanValue: body.finished ?? false } },
    ]
  );

  if (body.finished) {
    await executeStatement(
      // Set-once, as in sync: re-saving a finished attempt never moves its solve date.
      `UPDATE player_attempt SET finished_at = CURRENT_TIMESTAMP
       WHERE id = :id AND finished_at IS NULL`,
      [{ name: "id", value: { stringValue: attemptId } }]
    );

    const attemptRow = await executeStatement(
      `SELECT player FROM player_attempt WHERE id = :id`,
      [{ name: "id", value: { stringValue: attemptId } }]
    );
    const playerId = attemptRow.records[0]?.player as number;

    if (playerId) {
      const [newAchievements, xp] = await Promise.all([
        evaluateAndUnlock(playerId),
        solveXpForAttempts(playerId, [attemptId]),
      ]);
      return response(201, { snapshotId, newAchievements, xp });
    }
  }

  return response(201, { snapshotId });
}

export async function handler(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const method = event.httpMethod;
  const hasId = !!event.pathParameters?.id;
  const subResource = event.pathParameters?.proxy;

  switch (true) {
    case method === "POST" && !hasId:
      return createAttempt(event);
    case method === "GET" && !hasId:
      return listAttempts(event);
    case method === "GET" && hasId && subResource === "snapshot":
      return getAttemptSnapshot(event);
    case method === "GET" && hasId && subResource === "snapshots":
      if (event.queryStringParameters?.snapshotId) {
        return getSnapshotById(event);
      }
      return listAttemptSnapshots(event);
    case method === "POST" && hasId && subResource === "snapshot":
      return saveSnapshot(event);
    default:
      return response(405, { error: "Method not allowed" });
  }
}
