import { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { Field } from "@aws-sdk/client-rds-data";
import { executeStatement } from "../lib/db";
import { parseDifficultyScale } from "../lib/difficultyScale";

/**
 * Publishers: the magazines / book series collections come from. Each may set a
 * difficulty scale size that its collections inherit unless they set their own
 * (see collections.ts). Routes:
 *   GET    /publishers       every publisher, with its collection count
 *   POST   /publishers       { name, difficultyScale? }
 *   PATCH  /publishers/{id}  { name?, difficultyScale? }; a left-out field is kept
 *   DELETE /publishers/{id}  refused (409) while any collection uses it
 */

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

const PUBLISHER_SELECT = `
  SELECT pp.id, pp.name, pp.difficulty_scale,
         (SELECT COUNT(*) FROM puzzle_collections pc WHERE pc.publisher_id = pp.id)
           AS collection_count
  FROM puzzle_publishers pp`;

function isDuplicateName(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return /duplicate entry/i.test(message);
}

async function getPublisher(id: number) {
  const result = await executeStatement(`${PUBLISHER_SELECT} WHERE pp.id = :id`, [
    { name: "id", value: { longValue: id } },
  ]);
  return result.records[0] ? mapRecord(result.records[0]) : null;
}

async function listPublishers(): Promise<APIGatewayProxyResult> {
  const result = await executeStatement(`${PUBLISHER_SELECT} ORDER BY pp.name`);
  return response(200, { publishers: result.records.map(mapRecord) });
}

async function createPublisher(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  if (!event.body) return response(400, { error: "Missing request body" });
  const body = JSON.parse(event.body);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return response(400, { error: "name is required" });
  const scale = parseDifficultyScale(body.difficultyScale);
  if ("error" in scale) return response(400, { error: scale.error });

  try {
    const result = await executeStatement(
      `INSERT INTO puzzle_publishers (name, difficulty_scale) VALUES (:name, :scale)`,
      [
        { name: "name", value: { stringValue: name } },
        { name: "scale", value: scale.value == null ? { isNull: true } : { longValue: scale.value } },
      ]
    );
    return response(201, { publisher: await getPublisher(Number(result.generatedId)) });
  } catch (err) {
    if (isDuplicateName(err)) return response(409, { error: `Publisher "${name}" already exists` });
    throw err;
  }
}

async function updatePublisher(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const id = Number(event.pathParameters?.id);
  if (!id) return response(400, { error: "Missing publisher id" });
  if (!event.body) return response(400, { error: "Missing request body" });
  const body = JSON.parse(event.body);

  const sets: string[] = [];
  const params: { name: string; value: Field }[] = [{ name: "id", value: { longValue: id } }];
  if (body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return response(400, { error: "name is required" });
    sets.push("name = :name");
    params.push({ name: "name", value: { stringValue: name } });
  }
  const scale = parseDifficultyScale(body.difficultyScale);
  if ("error" in scale) return response(400, { error: scale.error });
  if (scale.value !== undefined) {
    sets.push("difficulty_scale = :scale");
    params.push({ name: "scale", value: scale.value === null ? { isNull: true } : { longValue: scale.value } });
  }
  if (sets.length === 0) return response(400, { error: "No fields to update" });
  if (!(await getPublisher(id))) return response(404, { error: "Publisher not found" });

  try {
    await executeStatement(`UPDATE puzzle_publishers SET ${sets.join(", ")} WHERE id = :id`, params);
  } catch (err) {
    if (isDuplicateName(err)) return response(409, { error: `Publisher "${body.name.trim()}" already exists` });
    throw err;
  }
  return response(200, { publisher: await getPublisher(id) });
}

async function deletePublisher(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const id = Number(event.pathParameters?.id);
  if (!id) return response(400, { error: "Missing publisher id" });
  const publisher = await getPublisher(id);
  if (!publisher) return response(404, { error: "Publisher not found" });
  const count = Number(publisher.collectionCount ?? 0);
  if (count > 0) {
    return response(409, {
      error: `"${publisher.name}" still has ${count} collection${count === 1 ? "" : "s"}. Move them to another publisher first.`,
    });
  }
  await executeStatement("DELETE FROM puzzle_publishers WHERE id = :id", [
    { name: "id", value: { longValue: id } },
  ]);
  return response(204, null);
}

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const method = event.httpMethod;
  const hasId = !!event.pathParameters?.id;
  try {
    if (method === "GET" && !hasId) return await listPublishers();
    if (method === "POST" && !hasId) return await createPublisher(event);
    if (method === "PATCH" && hasId) return await updatePublisher(event);
    if (method === "DELETE" && hasId) return await deletePublisher(event);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("publishers failed", err);
    return response(500, { error: `Publisher request failed: ${message}` });
  }
  return response(405, { error: "Method not allowed" });
}
