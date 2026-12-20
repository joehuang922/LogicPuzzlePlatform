import { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { v4 as uuidv4 } from "uuid";
import { executeStatement } from "../lib/db";
import { validateCanon } from "../lib/schema";
import { gate, getPlugin } from "@puzzle/solver";
import { CreatePuzzleRequest } from "../models/types";
import { settleInBackground } from "../lib/settleLater";

// Run the registration gate for supported puzzle types. Returns the validation status
// and (when unique) the solution to persist, or throws a 400-worthy Error when the
// puzzle has no unique solution. Types with no registered solver bypass the gate and
// return { status: null } (D8).
//
// A verdict of "unknown" means the gate's search budget ran out before it could prove
// uniqueness (almost always a mis-parsed/pathological board). On the interactive
// create/edit path we reject it like none/multiple so a human fixes the canon rather than
// registering an unproven puzzle; the backfill, which recomputes gates offline, records
// "unknown" instead (see backfill-solver.ts) so the board surfaces in editorial review.
// `allowUnverified` is the admin's override ("the solver rejected it, create it anyway"),
// offered after a timeout: the gate is skipped and the board is recorded as "unknown"
// with no solution, so it stays in the flagged review set until the background retry
// (settleLater.ts) settles it with a longer budget.
function runGate(
  puzzleType: number,
  canon: unknown,
  allowUnverified = false
): { status: string | null; solution: string | null } {
  if (allowUnverified) {
    return { status: getPlugin(puzzleType) ? "unknown" : null, solution: null };
  }
  const result = gate(puzzleType, canon);
  if (!result) return { status: null, solution: null };
  if (result.verdict === "none") {
    throw new GateNoneError();
  }
  if (result.verdict === "multiple") {
    throw new Error("Puzzle has multiple solutions and cannot be registered");
  }
  if (result.verdict === "unknown") {
    throw new GateUnknownError();
  }
  return { status: "unique", solution: JSON.stringify(result.solution) };
}

// Error code on the 400 for an "unknown" verdict, so clients can offer the override
// (resubmit with allowUnverified) for exactly this rejection.
const GATE_UNKNOWN_CODE = "gate_unknown";

class GateUnknownError extends Error {
  constructor() {
    super("Puzzle could not be solved within the time limit; check the clues");
  }
}

// Error code on the 400 for a "none" verdict (the gate proved the board unsolvable), so
// clients can ask the parser's diagnose mode which clue was misread.
const GATE_NONE_CODE = "gate_none";

class GateNoneError extends Error {
  constructor() {
    super("Puzzle has no solution and cannot be registered");
  }
}

function gateErrorResponse(err: unknown): APIGatewayProxyResult {
  const message = err instanceof Error ? err.message : "Invalid canonRepr";
  const code =
    err instanceof GateUnknownError ? GATE_UNKNOWN_CODE : err instanceof GateNoneError ? GATE_NONE_CODE : undefined;
  return response(400, code ? { error: message, code } : { error: message });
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

const PUZZLE_SELECT = `
  SELECT pq.*,
         pt.name AS puzzle_type_name,
         pt.jp_label AS puzzle_type_jp_label,
         pc.name AS src_collection_name,
         pc.cover_src AS src_collection_cover_src
  FROM puzzle_questions pq
  JOIN puzzle_types pt ON pq.puzzle_type = pt.id
  LEFT JOIN puzzle_collections pc ON pq.src_collection = pc.id`;

async function listPuzzles(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const puzzleType = event.queryStringParameters?.puzzleType;
  const srcCollection = event.queryStringParameters?.srcCollection;
  const limit = event.queryStringParameters?.limit;
  const validation = event.queryStringParameters?.validation;
  // "recent": only puzzles with at least one attempt (any player), most recently
  // played first. Home's top list.
  const played = event.queryStringParameters?.played === "recent";

  let sql = PUZZLE_SELECT;
  if (played) {
    sql += `
  JOIN (SELECT question, MAX(changed_at) AS last_played
        FROM player_attempt GROUP BY question) pa ON pa.question = pq.id`;
  }
  const params: { name: string; value: any }[] = [];
  // Hide soft-deleted puzzles from listings (getPuzzle still resolves them).
  const conditions: string[] = ["pq.deleted_at IS NULL"];

  // Editorial review set: puzzles the registration gate could not uniquely solve —
  // proven multiple/none, plus "unknown" (search budget ran out, likely a mis-parse).
  if (validation === "flagged") {
    conditions.push("pq.validation_status IN ('multiple', 'none', 'unknown')");
  }

  if (puzzleType) {
    conditions.push("pq.puzzle_type = :puzzleType");
    params.push({
      name: "puzzleType",
      value: { longValue: Number(puzzleType) },
    });
  }

  // "0" is the clients' default collection id for puzzles with no collection.
  if (srcCollection === "none" || srcCollection === "0") {
    conditions.push("pq.src_collection IS NULL");
  } else if (srcCollection) {
    conditions.push("pq.src_collection = :srcCollection");
    params.push({
      name: "srcCollection",
      value: { longValue: Number(srcCollection) },
    });
  }

  if (conditions.length > 0) {
    sql += " WHERE " + conditions.join(" AND ");
  }

  sql += played ? " ORDER BY pa.last_played DESC" : " ORDER BY pq.created_at DESC";

  if (limit && Number(limit) > 0) {
    sql += ` LIMIT ${Number(limit)}`;
  }

  const result = await executeStatement(sql, params);
  return response(200, { puzzles: result.records.map(mapRecord) });
}

async function getPuzzle(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const id = event.pathParameters?.id;
  if (!id) return response(400, { error: "Missing puzzle id" });

  const result = await executeStatement(
    `${PUZZLE_SELECT} WHERE pq.id = :id`,
    [{ name: "id", value: { stringValue: id } }]
  );

  if (result.records.length === 0) {
    return response(404, { error: "Puzzle not found" });
  }

  return response(200, { puzzle: mapRecord(result.records[0]) });
}

/**
 * A sealed collection is closed to new puzzles: none may be created in it or moved
 * into it. Returns the 400 to send, or null when [collectionId] may take puzzles.
 * A puzzle already in a sealed collection stays editable (see updatePuzzle).
 */
async function sealedTargetError(
  collectionId: number | null | undefined
): Promise<APIGatewayProxyResult | null> {
  if (!collectionId) return null;
  const res = await executeStatement(
    // SELECT * so a database without the sealed column yet reads as unsealed.
    "SELECT * FROM puzzle_collections WHERE id = :id",
    [{ name: "id", value: { longValue: Number(collectionId) } }]
  );
  const row = res.records[0];
  if (!row) return response(400, { error: `Collection ${collectionId} does not exist` });
  if (row.sealed) {
    return response(400, { error: `Collection "${row.name}" is sealed and takes no new puzzles` });
  }
  return null;
}

async function createPuzzle(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  if (!event.body) return response(400, { error: "Missing request body" });

  const body: CreatePuzzleRequest = JSON.parse(event.body);
  if (!body.puzzleType || !body.canonRepr || body.difficulty == null) {
    return response(400, {
      error: "puzzleType, difficulty, and canonRepr are required",
    });
  }

  const sealed = await sealedTargetError(body.srcCollection);
  if (sealed) return sealed;

  let gateResult: { status: string | null; solution: string | null };
  try {
    validateCanon(body.puzzleType, body.canonRepr);
    gateResult = runGate(body.puzzleType, body.canonRepr, !!body.allowUnverified);
  } catch (err: unknown) {
    return gateErrorResponse(err);
  }

  const id = uuidv4();

  await executeStatement(
    `INSERT INTO puzzle_questions (id, puzzle_type, title, author, difficulty, width, height, canon_repr, src_collection, special, solution_repr, validation_status)
     VALUES (:id, :puzzleType, :title, :author, :difficulty, :width, :height, :canonRepr, :srcCollection, :special, :solutionRepr, :validationStatus)`,
    [
      { name: "id", value: { stringValue: id } },
      { name: "puzzleType", value: { longValue: body.puzzleType } },
      { name: "title", value: body.title ? { stringValue: body.title } : { isNull: true } },
      { name: "author", value: body.author ? { stringValue: body.author } : { isNull: true } },
      { name: "difficulty", value: { longValue: body.difficulty } },
      { name: "width", value: body.width != null ? { longValue: body.width } : { isNull: true } },
      { name: "height", value: body.height != null ? { longValue: body.height } : { isNull: true } },
      { name: "canonRepr", value: { stringValue: JSON.stringify(body.canonRepr) } },
      { name: "srcCollection", value: body.srcCollection != null ? { longValue: body.srcCollection } : { isNull: true } },
      { name: "special", value: { booleanValue: !!body.special } },
      { name: "solutionRepr", value: gateResult.solution != null ? { stringValue: gateResult.solution } : { isNull: true } },
      { name: "validationStatus", value: gateResult.status != null ? { stringValue: gateResult.status } : { isNull: true } },
    ]
  );
  if (gateResult.status === "unknown") await settleInBackground(id);

  return response(201, { id });
}

async function updatePuzzle(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const id = event.pathParameters?.id;
  if (!id) return response(400, { error: "Missing puzzle id" });
  if (!event.body) return response(400, { error: "Missing request body" });

  const body = JSON.parse(event.body);
  const sets: string[] = [];
  const params: { name: string; value: any }[] = [
    { name: "id", value: { stringValue: id } },
  ];

  if (body.title !== undefined) {
    sets.push("title = :title");
    params.push({ name: "title", value: body.title ? { stringValue: body.title } : { isNull: true } });
  }
  if (body.author !== undefined) {
    sets.push("author = :author");
    params.push({ name: "author", value: body.author ? { stringValue: body.author } : { isNull: true } });
  }
  if (body.difficulty !== undefined) {
    sets.push("difficulty = :difficulty");
    params.push({ name: "difficulty", value: { longValue: body.difficulty } });
  }
  // Saved past a gate timeout: settle it in the background once the row is written.
  let settle = false;
  if (body.canonRepr !== undefined) {
    const existing = await executeStatement(
      "SELECT puzzle_type FROM puzzle_questions WHERE id = :id",
      [{ name: "id", value: { stringValue: id } }]
    );
    if (existing.records.length === 0) return response(404, { error: "Puzzle not found" });
    const puzzleType = existing.records[0].puzzle_type as number;

    let gateResult: { status: string | null; solution: string | null };
    try {
      validateCanon(puzzleType, body.canonRepr);
      gateResult = runGate(puzzleType, body.canonRepr, !!body.allowUnverified);
    } catch (err: unknown) {
      return gateErrorResponse(err);
    }
    settle = gateResult.status === "unknown";

    sets.push("canon_repr = :canonRepr");
    params.push({ name: "canonRepr", value: { stringValue: JSON.stringify(body.canonRepr) } });

    // Recompute the gate outcome whenever the canon changes so solution_repr and
    // validation_status never drift from the stored puzzle.
    sets.push("solution_repr = :solutionRepr");
    params.push({ name: "solutionRepr", value: gateResult.solution != null ? { stringValue: gateResult.solution } : { isNull: true } });
    sets.push("validation_status = :validationStatus");
    params.push({ name: "validationStatus", value: gateResult.status != null ? { stringValue: gateResult.status } : { isNull: true } });

    if (body.canonRepr.hints) {
      sets.push("width = :width, height = :height");
      params.push({ name: "width", value: { longValue: 9 } });
      params.push({ name: "height", value: { longValue: 9 } });
    } else if (body.canonRepr.subboards) {
      const w = Math.max(...body.canonRepr.subboards.map((b: { x: number }) => b.x)) + 9;
      const h = Math.max(...body.canonRepr.subboards.map((b: { y: number }) => b.y)) + 9;
      sets.push("width = :width, height = :height");
      params.push({ name: "width", value: { longValue: w } });
      params.push({ name: "height", value: { longValue: h } });
    } else if (body.canonRepr.cells) {
      sets.push("width = :width, height = :height");
      params.push({ name: "width", value: { longValue: body.canonRepr.cells[0].length } });
      params.push({ name: "height", value: { longValue: body.canonRepr.cells.length } });
    } else if (body.canonRepr.rowClues && body.canonRepr.colClues) {
      sets.push("width = :width, height = :height");
      params.push({ name: "width", value: { longValue: body.canonRepr.colClues.length } });
      params.push({ name: "height", value: { longValue: body.canonRepr.rowClues.length } });
    } else if (typeof body.width === "number" && typeof body.height === "number") {
      // A canon shape not measured above (e.g. heyawake's rooms): take the client's size,
      // as createPuzzle does.
      sets.push("width = :width, height = :height");
      params.push({ name: "width", value: { longValue: body.width } });
      params.push({ name: "height", value: { longValue: body.height } });
    }
  }

  if (body.srcCollection !== undefined) {
    // Moving into a sealed collection is refused; re-sending the puzzle's current
    // collection (clients PATCH it on every save) is not a move.
    if (body.srcCollection) {
      const current = await executeStatement(
        "SELECT src_collection FROM puzzle_questions WHERE id = :id",
        [{ name: "id", value: { stringValue: id } }]
      );
      if (Number(current.records[0]?.src_collection ?? 0) !== Number(body.srcCollection)) {
        const sealed = await sealedTargetError(body.srcCollection);
        if (sealed) return sealed;
      }
    }
    sets.push("src_collection = :srcCollection");
    params.push({
      name: "srcCollection",
      value: body.srcCollection ? { longValue: body.srcCollection } : { isNull: true },
    });
  }

  if (body.special !== undefined) {
    sets.push("special = :special");
    params.push({ name: "special", value: { booleanValue: !!body.special } });
  }

  if (sets.length === 0) return response(400, { error: "No fields to update" });

  await executeStatement(
    `UPDATE puzzle_questions SET ${sets.join(", ")} WHERE id = :id`,
    params
  );
  if (settle) await settleInBackground(id);

  const updated = await executeStatement(
    `${PUZZLE_SELECT} WHERE pq.id = :id`,
    [{ name: "id", value: { stringValue: id } }]
  );

  return response(200, { puzzle: mapRecord(updated.records[0]) });
}

async function deletePuzzle(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const id = event.pathParameters?.id;
  if (!id) return response(400, { error: "Missing puzzle id" });

  // Soft delete: keep the row so any offline attempt with an FK to it can still
  // sync. listPuzzles hides deleted rows; getPuzzle still resolves them.
  await executeStatement(
    "UPDATE puzzle_questions SET deleted_at = CURRENT_TIMESTAMP WHERE id = :id",
    [{ name: "id", value: { stringValue: id } }]
  );

  return response(204, null);
}

export async function handler(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const method = event.httpMethod;
  const hasId = !!event.pathParameters?.id;

  switch (true) {
    case method === "GET" && !hasId:
      return listPuzzles(event);
    case method === "GET" && hasId:
      return getPuzzle(event);
    case method === "POST":
      return createPuzzle(event);
    case method === "PATCH" && hasId:
      return updatePuzzle(event);
    case method === "DELETE" && hasId:
      return deletePuzzle(event);
    default:
      return response(405, { error: "Method not allowed" });
  }
}
