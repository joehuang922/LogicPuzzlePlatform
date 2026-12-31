import { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { Field } from "@aws-sdk/client-rds-data";
import { executeStatement } from "../lib/db";
import { MemberPuzzle, RelayMember, chainProblems, parseMembers } from "../lib/relayGroups";

/**
 * Question relay groups (docs/relay/relay.md): consecutive sudoku-family questions of
 * one collection linked by label cells. A group only describes the chain; its members
 * are standalone puzzles, so editing, moving or deleting one is not guarded here.
 * Routes (admin):
 *   GET    /relay-groups?srcCollection=N  the collection's groups
 *   GET    /relay-groups/{id}             one group, its members' puzzles, and what no
 *                                         longer fits ("problems": a member deleted,
 *                                         moved, or its carried given edited away)
 *   POST   /relay-groups                  { srcCollection, name?, members }
 *   PATCH  /relay-groups/{id}             { name?, append? }: rename, or add members
 *                                         to the end (continuing the chain)
 *   DELETE /relay-groups/{id}             the grouping only; the puzzles stay
 * A chain with problems (lib/relayGroups.ts) is refused with 400 and the list.
 */

function response(statusCode: number, body: unknown): APIGatewayProxyResult {
  return {
    statusCode,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
    body: JSON.stringify(body),
  };
}

// Until docs/relay/relay-groups.sql has been run, say so instead of failing obscurely.
const MISSING_TABLE =
  "The database has no puzzle_relay_groups table yet. Run: player/api/db.sh --file docs/relay/relay-groups.sql";

function isMissingTable(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return /puzzle_relay_groups' doesn't exist/i.test(message);
}

function parseJson(value: unknown): unknown {
  if (typeof value !== "string") return value ?? null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

interface GroupRow {
  id: number;
  srcCollection: number;
  name: string | null;
  members: RelayMember[];
  createdAt: string;
  updatedAt: string;
}

function groupFromRecord(r: Record<string, unknown>): GroupRow {
  return {
    id: Number(r.id),
    srcCollection: Number(r.src_collection),
    name: (r.name as string | null) ?? null,
    members: (parseJson(r.members) as RelayMember[]) ?? [],
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

const GROUP_SELECT = "SELECT id, src_collection, name, members, created_at, updated_at FROM puzzle_relay_groups";

async function loadGroup(id: number): Promise<GroupRow | null> {
  const result = await executeStatement(`${GROUP_SELECT} WHERE id = :id`, [{ name: "id", value: { longValue: id } }]);
  return result.records[0] ? groupFromRecord(result.records[0]) : null;
}

/** The members' puzzles, as the chain check sees them (missing ids are left out). */
async function loadPuzzles(ids: string[]): Promise<Map<string, MemberPuzzle & { validationStatus: string | null }>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const params: { name: string; value: Field }[] = unique.map((id, i) => ({ name: `p${i}`, value: { stringValue: id } }));
  const result = await executeStatement(
    `SELECT id, title, puzzle_type, src_collection, deleted_at, canon_repr, solution_repr, validation_status
     FROM puzzle_questions WHERE id IN (${unique.map((_, i) => `:p${i}`).join(", ")})`,
    params
  );
  return new Map(
    result.records.map((r) => {
      const status = (r.validation_status as string | null) ?? null;
      const puzzle = {
        id: String(r.id),
        title: (r.title as string | null) ?? null,
        puzzleType: Number(r.puzzle_type),
        srcCollection: r.src_collection == null ? null : Number(r.src_collection),
        deleted: r.deleted_at != null,
        canon: parseJson(r.canon_repr),
        // Only a proven solution counts.
        solution: status === "unique" ? parseJson(r.solution_repr) : null,
        validationStatus: status,
      };
      return [puzzle.id, puzzle];
    })
  );
}

/** Null when the collection takes a group, else the refusal. */
async function collectionRefusal(srcCollection: number): Promise<APIGatewayProxyResult | null> {
  const result = await executeStatement("SELECT sealed FROM puzzle_collections WHERE id = :id", [
    { name: "id", value: { longValue: srcCollection } },
  ]);
  const row = result.records[0];
  if (!row) return response(404, { error: "Collection not found" });
  if (row.sealed === true || Number(row.sealed) === 1) {
    return response(409, { error: "This collection is sealed: no new relay groups in it" });
  }
  return null;
}

function refusal(problems: string[]): APIGatewayProxyResult {
  return response(400, { error: `The relay chain can't be saved: ${problems.join("; ")}`, problems });
}

async function listGroups(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const srcCollection = Number(event.queryStringParameters?.srcCollection);
  if (!Number.isInteger(srcCollection) || srcCollection <= 0) {
    return response(400, { error: "srcCollection is required" });
  }
  const result = await executeStatement(`${GROUP_SELECT} WHERE src_collection = :c ORDER BY id`, [
    { name: "c", value: { longValue: srcCollection } },
  ]);
  return response(200, { groups: result.records.map(groupFromRecord) });
}

async function getGroup(id: number): Promise<APIGatewayProxyResult> {
  const group = await loadGroup(id);
  if (!group) return response(404, { error: "Relay group not found" });
  const puzzles = await loadPuzzles(group.members.map((m) => m.puzzleId));
  return response(200, {
    group,
    puzzles: group.members.map((m) => {
      const p = puzzles.get(m.puzzleId);
      return p
        ? {
            id: p.id,
            title: p.title,
            puzzleType: p.puzzleType,
            srcCollection: p.srcCollection,
            deleted: p.deleted,
            validationStatus: p.validationStatus,
            canonRepr: p.canon,
            solutionRepr: p.solution,
          }
        : { id: m.puzzleId, missing: true };
    }),
    problems: chainProblems(group.members, puzzles, group.srcCollection),
  });
}

async function createGroup(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  if (!event.body) return response(400, { error: "Missing request body" });
  const body = JSON.parse(event.body);
  const srcCollection = Number(body.srcCollection);
  if (!Number.isInteger(srcCollection) || srcCollection <= 0) {
    return response(400, { error: "srcCollection is required" });
  }
  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : null;
  const parsed = parseMembers(body.members);
  if ("error" in parsed) return response(400, { error: parsed.error });

  const refused = await collectionRefusal(srcCollection);
  if (refused) return refused;
  const problems = chainProblems(parsed.members, await loadPuzzles(parsed.members.map((m) => m.puzzleId)), srcCollection);
  if (problems.length) return refusal(problems);

  const result = await executeStatement(
    "INSERT INTO puzzle_relay_groups (src_collection, name, members) VALUES (:c, :name, :members)",
    [
      { name: "c", value: { longValue: srcCollection } },
      { name: "name", value: name === null ? { isNull: true } : { stringValue: name } },
      { name: "members", value: { stringValue: JSON.stringify(parsed.members) } },
    ]
  );
  return response(201, { group: await loadGroup(Number(result.generatedId)) });
}

async function updateGroup(id: number, event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  if (!event.body) return response(400, { error: "Missing request body" });
  const body = JSON.parse(event.body);
  const group = await loadGroup(id);
  if (!group) return response(404, { error: "Relay group not found" });

  const sets: string[] = [];
  const params: { name: string; value: Field }[] = [{ name: "id", value: { longValue: id } }];
  if (body.name !== undefined) {
    const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : null;
    sets.push("name = :name");
    params.push({ name: "name", value: name === null ? { isNull: true } : { stringValue: name } });
  }
  if (body.append !== undefined) {
    const parsed = parseMembers(body.append);
    if ("error" in parsed) return response(400, { error: parsed.error.replace(/^members/, "append") });
    const refused = await collectionRefusal(group.srcCollection);
    if (refused) return refused;
    const members = [...group.members, ...parsed.members];
    const problems = chainProblems(members, await loadPuzzles(members.map((m) => m.puzzleId)), group.srcCollection);
    if (problems.length) return refusal(problems);
    sets.push("members = :members");
    params.push({ name: "members", value: { stringValue: JSON.stringify(members) } });
  }
  if (sets.length === 0) return response(400, { error: "No fields to update" });
  await executeStatement(`UPDATE puzzle_relay_groups SET ${sets.join(", ")} WHERE id = :id`, params);
  return response(200, { group: await loadGroup(id) });
}

async function deleteGroup(id: number): Promise<APIGatewayProxyResult> {
  const result = await executeStatement("DELETE FROM puzzle_relay_groups WHERE id = :id", [
    { name: "id", value: { longValue: id } },
  ]);
  if (result.numberOfRecordsUpdated === 0) return response(404, { error: "Relay group not found" });
  return response(204, null);
}

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const method = event.httpMethod;
  const rawId = event.pathParameters?.id;
  const id = Number(rawId);
  if (rawId !== undefined && (!Number.isInteger(id) || id <= 0)) {
    return response(400, { error: "Bad relay group id" });
  }
  try {
    if (method === "GET" && rawId === undefined) return await listGroups(event);
    if (method === "GET") return await getGroup(id);
    if (method === "POST" && rawId === undefined) return await createGroup(event);
    if (method === "PATCH" && rawId !== undefined) return await updateGroup(id, event);
    if (method === "DELETE" && rawId !== undefined) return await deleteGroup(id);
  } catch (err: unknown) {
    if (isMissingTable(err)) return response(500, { error: MISSING_TABLE });
    const message = err instanceof Error ? err.message : String(err);
    console.error("relay-groups failed", err);
    return response(500, { error: `Relay group request failed: ${message}` });
  }
  return response(405, { error: "Method not allowed" });
}
