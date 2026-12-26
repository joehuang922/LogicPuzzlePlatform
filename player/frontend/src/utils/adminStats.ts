import type { Collection, PuzzleType, SizeCounts } from "../api/client";

export interface TypeCount {
  type: PuzzleType;
  count: number;
  /** Share of all questions, 0..1. */
  share: number;
}

export interface AdminStats {
  questionCount: number;
  topTypes: TypeCount[];
  typeCount: number;
  /** Types with at least one live question. */
  typesWithQuestions: number;
  incubatingTypeCount: number;
  collectionCount: number;
  sealedCollectionCount: number;
  /** Live questions in sealed collections. */
  sealedQuestionCount: number;
  /** Collections holding no live question. */
  emptyCollectionCount: number;
  /** Live questions in no collection. */
  uncollectedCount: number;
  /** Live BIG / GIANT questions; null when the API didn't send them. */
  sizeCounts: SizeCounts | null;
}

/** The API may send counts as numbers or numeric strings, and flags as 0/1. */
const num = (v: unknown) => Number(v ?? 0) || 0;
const flag = (v: unknown) => v === true || Number(v) === 1;

/**
 * The admin dashboard's figures, from the public /puzzle-types and /collections
 * responses. Question count is the sum of per-type live counts, so it includes
 * questions in no collection. Top types break ties by type id.
 */
export function computeAdminStats(
  puzzleTypes: PuzzleType[],
  collections: Collection[],
  uncollectedCount = 0,
  sizeCounts: SizeCounts | null = null,
  topN = 3
): AdminStats {
  const counts = puzzleTypes.map((type) => ({ type, count: num(type.puzzleCount) }));
  const questionCount = counts.reduce((sum, c) => sum + c.count, 0);
  const topTypes = counts
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count || a.type.id - b.type.id)
    .slice(0, topN)
    .map((c) => ({ ...c, share: questionCount ? c.count / questionCount : 0 }));

  const sealed = collections.filter((c) => flag(c.sealed));
  return {
    questionCount,
    topTypes,
    typeCount: puzzleTypes.length,
    typesWithQuestions: counts.filter((c) => c.count > 0).length,
    incubatingTypeCount: puzzleTypes.filter((t) => flag(t.incubating)).length,
    collectionCount: collections.length,
    sealedCollectionCount: sealed.length,
    sealedQuestionCount: sealed.reduce((sum, c) => sum + num(c.puzzleCount), 0),
    emptyCollectionCount: collections.filter((c) => num(c.puzzleCount) === 0).length,
    uncollectedCount: num(uncollectedCount),
    sizeCounts,
  };
}
