/**
 * A difficulty scale size: how many difficulty levels a publisher (or one of its
 * collections) prints, e.g. 5 for ★★☆☆☆ or 10 for "Lv.7/10". The parser uses it
 * when a page shows a level but not the maximum. Below 3 the parser can't map a
 * scale onto the platform's five levels.
 */
export const MIN_DIFFICULTY_SCALE = 3;
export const MAX_DIFFICULTY_SCALE = 20;

/**
 * Reads a request body's difficultyScale: undefined (left out, keep the stored
 * value), null (cleared; also an empty string or 0, since the Android client
 * leaves nulls out of its JSON), or a whole number in range.
 * Returns { error } for anything else.
 */
export function parseDifficultyScale(
  value: unknown
): { value: number | null | undefined } | { error: string } {
  if (value === undefined) return { value: undefined };
  if (value === null || value === "" || value === 0) return { value: null };
  const n = typeof value === "string" ? Number(value.trim()) : value;
  if (
    typeof n !== "number" ||
    !Number.isInteger(n) ||
    n < MIN_DIFFICULTY_SCALE ||
    n > MAX_DIFFICULTY_SCALE
  ) {
    return {
      error: `difficultyScale must be a whole number from ${MIN_DIFFICULTY_SCALE} to ${MAX_DIFFICULTY_SCALE}`,
    };
  }
  return { value: n };
}
