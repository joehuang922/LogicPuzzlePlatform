import { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { Field } from "@aws-sdk/client-rds-data";
import { executeStatement } from "../lib/db";
import { parseDifficultyScale } from "../lib/difficultyScale";
import { CoverError, ingestCover, s3CoverStore } from "../lib/coverImage";
import { SEAL_BLOCKING_STATUSES, SealBlocker, sealBlockedMessage } from "../lib/sealGuard";

const coverStore = s3CoverStore(process.env.ASSETS_BUCKET!, process.env.ASSETS_CDN_URL!);

/** The cover to store for the body's coverSrc (copied into our bucket), or a 400. */
async function coverFromBody(
  src: unknown
): Promise<{ value: string | null } | { error: APIGatewayProxyResult }> {
  try {
    return { value: await ingestCover(src, coverStore) };
  } catch (err) {
    if (err instanceof CoverError) return { error: response(400, { error: err.message }) };
    throw err;
  }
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

/**
 * A collection row as every client reads it. `publisher` is the publisher's name
 * (clients before publishers existed read it as free text); `difficultyScale` is
 * the collection's own setting, `effectiveDifficultyScale` that or else its
 * publisher's: the scale size the parser assumes when a page prints a level
 * without its maximum.
 */
const COLLECTION_SELECT = `
  SELECT pc.id, pc.name, pc.publisher_id, pp.name AS publisher, pc.publish_at,
         pc.cover_src, pc.sealed, pc.difficulty_scale,
         COALESCE(pc.difficulty_scale, pp.difficulty_scale) AS effective_difficulty_scale,
         (SELECT COUNT(*) FROM puzzle_questions pq
          WHERE pq.src_collection = pc.id AND pq.deleted_at IS NULL) AS puzzle_count
  FROM puzzle_collections pc
  LEFT JOIN puzzle_publishers pp ON pp.id = pc.publisher_id`;

type Param = { name: string; value: Field };

/**
 * The publisher columns a create / update body asks for: `publisherId` (a number,
 * or null for none), or from clients that predate publishers a `publisher` name,
 * matched to an existing publisher or created. Returns undefined when the body
 * sets neither, or { error }.
 */
async function publisherFromBody(
  body: Record<string, unknown>
): Promise<{ id: number | null } | { error: string } | undefined> {
  if (body.publisherId !== undefined) {
    // 0 is none too: the Android client leaves nulls out of its JSON.
    if (body.publisherId === null || body.publisherId === "" || body.publisherId === 0) return { id: null };
    const id = Number(body.publisherId);
    if (!Number.isInteger(id) || id <= 0) return { error: "publisherId must be a publisher id" };
    const found = await executeStatement("SELECT id FROM puzzle_publishers WHERE id = :id", [
      { name: "id", value: { longValue: id } },
    ]);
    if (found.records.length === 0) return { error: `Publisher ${id} does not exist` };
    return { id };
  }
  if (body.publisher !== undefined) {
    const name = typeof body.publisher === "string" ? body.publisher.trim() : "";
    if (!name) return { id: null };
    const byName = () =>
      executeStatement("SELECT id FROM puzzle_publishers WHERE name = :name", [
        { name: "name", value: { stringValue: name } },
      ]);
    let found = await byName();
    if (found.records.length === 0) {
      await executeStatement(
        "INSERT IGNORE INTO puzzle_publishers (name) VALUES (:name)",
        [{ name: "name", value: { stringValue: name } }]
      );
      found = await byName();
    }
    return { id: Number(found.records[0].id) };
  }
  return undefined;
}

async function listCollections(): Promise<APIGatewayProxyResult> {
  const result = await executeStatement(`${COLLECTION_SELECT} ORDER BY pc.id`);
  // Puzzles with no collection; clients show them as a default collection with
  // id 0 (the "none" bucket the manifest, puzzle list and progress endpoints accept).
  const uncollected = await executeStatement(
    `SELECT COUNT(*) AS n FROM puzzle_questions
     WHERE src_collection IS NULL AND deleted_at IS NULL`
  );
  const uncollectedCount = Number(uncollected.records[0]?.n ?? 0);
  return response(200, { collections: result.records.map(mapRecord), uncollectedCount });
}

/**
 * A tiny change-detection manifest for the offline client: the (id, updatedAt,
 * deletedAt) of every puzzle in a collection, with no canon_repr. The client
 * diffs this against its local copy to find edited / added / deleted puzzles
 * and only re-downloads full content for the ones that actually changed.
 * Includes soft-deleted rows so the client can hide them locally.
 */
async function collectionManifest(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const id = event.pathParameters?.id;
  if (!id) return response(400, { error: "Missing collection id" });

  // Id 0 is the default collection: puzzles with no collection.
  const none = Number(id) === 0;
  const result = await executeStatement(
    `SELECT id, updated_at, deleted_at
     FROM puzzle_questions
     WHERE ${none ? "src_collection IS NULL" : "src_collection = :id"}
     ORDER BY id`,
    none ? [] : [{ name: "id", value: { longValue: Number(id) } }]
  );

  return response(200, { puzzles: result.records.map(mapRecord) });
}

async function createCollection(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  if (!event.body) return response(400, { error: "Missing request body" });

  const body = JSON.parse(event.body);
  if (!body.name) {
    return response(400, { error: "name is required" });
  }
  const publisher = await publisherFromBody(body);
  if (publisher && "error" in publisher) return response(400, { error: publisher.error });
  const scale = parseDifficultyScale(body.difficultyScale);
  if ("error" in scale) return response(400, { error: scale.error });
  const cover = await coverFromBody(body.coverSrc);
  if ("error" in cover) return cover.error;

  const result = await executeStatement(
    `INSERT INTO puzzle_collections (name, publisher_id, publish_at, cover_src, difficulty_scale)
     VALUES (:name, :publisherId, :publishAt, :coverSrc, :difficultyScale)`,
    [
      { name: "name", value: { stringValue: body.name } },
      { name: "publisherId", value: publisher?.id ? { longValue: publisher.id } : { isNull: true } },
      { name: "difficultyScale", value: scale.value ? { longValue: scale.value } : { isNull: true } },
      { name: "publishAt", value: body.publishAt ? { stringValue: body.publishAt } : { isNull: true } },
      { name: "coverSrc", value: cover.value ? { stringValue: cover.value } : { isNull: true } },
    ]
  );

  return response(201, { id: result.generatedId, coverSrc: cover.value });
}

/**
 * PATCH /collections/{id}: the admin edit. Every property is editable; a field
 * left out of the body is kept, and an empty optional field is cleared. The
 * publisher is `publisherId` (or a legacy `publisher` name, see
 * publisherFromBody); `difficultyScale` null inherits the publisher's. `sealed`
 * is set only here (new collections start unsealed): a sealed collection takes no
 * new puzzles (see sealedTargetError in puzzles.ts). Sealing is refused while a
 * live puzzle in it is flagged by the autosolver (see lib/sealGuard.ts); only the
 * unsealed -> sealed change is checked, since clients send `sealed` back on every
 * edit. Returns the updated row.
 */
async function updateCollection(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const id = Number(event.pathParameters?.id);
  if (!id) return response(400, { error: "Missing collection id" });
  if (!event.body) return response(400, { error: "Missing request body" });

  const body = JSON.parse(event.body);
  const sets: string[] = [];
  const params: Param[] = [{ name: "id", value: { longValue: id } }];

  const existing = await executeStatement(
    "SELECT id, cover_src, sealed FROM puzzle_collections WHERE id = :id",
    [{ name: "id", value: { longValue: id } }]
  );
  if (existing.records.length === 0) return response(404, { error: "Collection not found" });
  const currentCover = (existing.records[0].cover_src as string | null) ?? "";
  const currentlySealed = !!existing.records[0].sealed;

  if (body.name !== undefined) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      return response(400, { error: "name is required" });
    }
    sets.push("name = :name");
    params.push({ name: "name", value: { stringValue: body.name.trim() } });
  }
  const publisher = await publisherFromBody(body);
  if (publisher && "error" in publisher) return response(400, { error: publisher.error });
  if (publisher) {
    sets.push("publisher_id = :publisherId");
    params.push({ name: "publisherId", value: publisher.id ? { longValue: publisher.id } : { isNull: true } });
  }
  const scale = parseDifficultyScale(body.difficultyScale);
  if ("error" in scale) return response(400, { error: scale.error });
  if (scale.value !== undefined) {
    sets.push("difficulty_scale = :difficultyScale");
    params.push({ name: "difficultyScale", value: scale.value ? { longValue: scale.value } : { isNull: true } });
  }
  if (body.publishAt !== undefined) {
    const v = typeof body.publishAt === "string" ? body.publishAt.trim() : "";
    sets.push("publish_at = :publishAt");
    params.push({ name: "publishAt", value: v ? { stringValue: v } : { isNull: true } });
  }
  // Clients send the cover back unchanged on every edit: only a new one is copied in.
  const coverChanged =
    body.coverSrc !== undefined &&
    (typeof body.coverSrc === "string" ? body.coverSrc.trim() : "") !== currentCover;
  if (coverChanged) {
    const cover = await coverFromBody(body.coverSrc);
    if ("error" in cover) return cover.error;
    sets.push("cover_src = :coverSrc");
    params.push({ name: "coverSrc", value: cover.value ? { stringValue: cover.value } : { isNull: true } });
  }
  if (body.sealed !== undefined) {
    if (body.sealed && !currentlySealed) {
      const blocked = sealBlockedMessage(await sealBlockers(id));
      if (blocked) return response(400, { error: blocked, code: "seal_blocked" });
    }
    sets.push("sealed = :sealed");
    params.push({ name: "sealed", value: { booleanValue: !!body.sealed } });
  }
  if (sets.length === 0) return response(400, { error: "No fields to update" });

  await executeStatement(
    `UPDATE puzzle_collections SET ${sets.join(", ")} WHERE id = :id`,
    params
  );

  const updated = await executeStatement(`${COLLECTION_SELECT} WHERE pc.id = :id`, [
    { name: "id", value: { longValue: id } },
  ]);
  return response(200, { collection: mapRecord(updated.records[0]) });
}

/** Live puzzles in the collection that block sealing it, in title order. */
async function sealBlockers(id: number): Promise<SealBlocker[]> {
  const statuses = SEAL_BLOCKING_STATUSES.map((st) => `'${st}'`).join(", ");
  const result = await executeStatement(
    `SELECT id, title, validation_status FROM puzzle_questions
      WHERE src_collection = :id AND deleted_at IS NULL
        AND validation_status IN (${statuses})
      ORDER BY title, id`,
    [{ name: "id", value: { longValue: id } }]
  );
  return result.records.map((r) => ({
    id: r.id as string,
    title: (r.title as string | null) ?? null,
    validationStatus: r.validation_status as string,
  }));
}

export async function handler(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  const method = event.httpMethod;
  const hasId = !!event.pathParameters?.id;
  const subResource = event.pathParameters?.proxy;

  if (method === "GET" && hasId && subResource === "manifest") {
    return collectionManifest(event);
  }
  if (method === "GET") {
    return listCollections();
  }
  if (method === "POST") {
    return createCollection(event);
  }
  if (method === "PATCH" && hasId && !subResource) {
    try {
      return await updateCollection(event);
    } catch (err: unknown) {
      // Answer with the database's reason rather than crashing into a bare 502.
      const message = err instanceof Error ? err.message : String(err);
      console.error("updateCollection failed", err);
      if (/unknown column 'sealed'/i.test(message)) {
        return response(500, {
          error:
            "The database has no puzzle_collections.sealed column yet. Run: " +
            "ALTER TABLE puzzle_collections ADD COLUMN sealed BOOLEAN NOT NULL DEFAULT FALSE",
        });
      }
      return response(500, { error: `Saving the collection failed: ${message}` });
    }
  }

  return response(405, { error: "Method not allowed" });
}
