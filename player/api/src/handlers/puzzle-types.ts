import { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { executeStatement } from "../lib/db";
import { COMBO_SUDOKU, countSizes, SizeCounts, SUDOKU } from "../lib/sizeTag";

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
 * Live BIG / GIANT puzzles over all types. Grouped by dimensions so the result stays
 * small, and canon_repr is parsed only for the types whose size tag needs it.
 */
async function loadSizeCounts(): Promise<SizeCounts> {
  const result = await executeStatement(
    `SELECT s.puzzle_type, s.width, s.height, s.subboards, s.hint_rows, COUNT(*) AS n
     FROM (
       SELECT pq.puzzle_type, pq.width, pq.height,
              CASE WHEN pq.puzzle_type = ${COMBO_SUDOKU}
                   THEN JSON_LENGTH(pq.canon_repr, '$.subboards') END AS subboards,
              CASE WHEN pq.puzzle_type = ${SUDOKU} AND COALESCE(pq.width, pq.height) IS NULL
                   THEN JSON_LENGTH(pq.canon_repr, '$.hints') END AS hint_rows
       FROM puzzle_questions pq
       WHERE pq.deleted_at IS NULL
     ) s
     GROUP BY s.puzzle_type, s.width, s.height, s.subboards, s.hint_rows`
  );
  return countSizes(
    result.records.map((r) => ({
      puzzleType: Number(r.puzzle_type),
      width: (r.width as number | null) ?? null,
      height: (r.height as number | null) ?? null,
      subboards: (r.subboards as number | null) ?? null,
      hintRows: (r.hint_rows as number | null) ?? null,
      n: Number(r.n),
    }))
  );
}

/** GET /puzzle-types; `?sizes=1` (the admin dashboard) adds `sizeCounts`. */
async function listPuzzleTypes(withSizes: boolean): Promise<APIGatewayProxyResult> {
  // puzzleCount: live (not soft-deleted) puzzles of the type, so clients can
  // list only the types that have puzzles (Android Home's type-first view).
  // incubating: experimental one-off types, ordered after every other type.
  const result = await executeStatement(
    `SELECT pt.id, pt.name, pt.jp_label AS jpLabel, pt.rule, pt.incubating,
            (SELECT COUNT(*) FROM puzzle_questions pq
              WHERE pq.puzzle_type = pt.id AND pq.deleted_at IS NULL) AS puzzleCount
     FROM puzzle_types pt ORDER BY pt.incubating, pt.id`
  );
  const puzzleTypes = result.records.map((r) => ({ ...r, incubating: Boolean(Number(r.incubating ?? 0)) }));
  if (!withSizes) return response(200, { puzzleTypes });
  return response(200, { puzzleTypes, sizeCounts: await loadSizeCounts() });
}

export async function handler(
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> {
  if (event.httpMethod === "GET") {
    return listPuzzleTypes(event.queryStringParameters?.sizes === "1");
  }
  return response(405, { error: "Method not allowed" });
}
