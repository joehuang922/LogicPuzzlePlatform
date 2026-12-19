/** BIG / GIANT size pills and the type-first grouping for Home. Mirrors the
 *  Android app's SizeTag.kt and groupTypePuzzlesByCollection; the API's
 *  lib/sizeTag.ts (mission assignment) mirrors sizeTag too. */

export type SizeTag = "BIG" | "GIANT";

interface Sized {
  puzzleType: number;
  width: number | null;
  height: number | null;
  canonRepr: Record<string, unknown>;
}

const SUDOKU = 1;
const COMBO_SUDOKU = 2;
const NONOGRAM = 6;
const KAKURO = 12;
const BLOCK_KAKURO = 62;
const PICTURESQUE_MAZE = 44;

function tagFor(value: number, big: number, giant: number): SizeTag | null {
  if (value >= giant) return "GIANT";
  if (value >= big) return "BIG";
  return null;
}

function arrayLength(value: unknown): number {
  return Array.isArray(value) ? value.length : 0;
}

/**
 * - sudoku: 16x16 and up is BIG, 25x25 and up GIANT;
 * - combo sudoku: 10+ subboards BIG, 20+ GIANT;
 * - kakuro and block kakuro: 500+ cells BIG, 1000+ GIANT (every cell is a sum to work out);
 * - nonogram: 3000+ cells BIG, 5000+ GIANT (60x90 is GIANT);
 * - picturesque maze: 9600+ cells (80x120) BIG, 28800+ (240x120) GIANT;
 * - every other type: 1000+ cells BIG, 2000+ GIANT.
 */
export function sizeTag(p: Sized): SizeTag | null {
  const cells = (p.width ?? 0) * (p.height ?? 0);
  switch (p.puzzleType) {
    case SUDOKU: {
      const side = Math.max(p.width ?? 0, p.height ?? 0) || arrayLength(p.canonRepr?.hints);
      return tagFor(side, 16, 25);
    }
    case COMBO_SUDOKU:
      return tagFor(arrayLength(p.canonRepr?.subboards), 10, 20);
    case KAKURO:
    case BLOCK_KAKURO:
      return tagFor(cells, 500, 1000);
    case NONOGRAM:
      return tagFor(cells, 3000, 5000);
    case PICTURESQUE_MAZE:
      return tagFor(cells, 9600, 28800);
    default:
      return tagFor(cells, 1000, 2000);
  }
}

/**
 * The Size column. Combo sudoku shows how many 9x9 boards it combines
 * ("5x"): its bounding box says little about how big it is. Every other
 * type shows its width x height. Mirrored by the Android app's sizeLabel.
 */
export function sizeLabel(p: Sized): string {
  if (p.puzzleType === COMBO_SUDOKU) {
    const boards = arrayLength(p.canonRepr?.subboards);
    if (boards) return `${boards}x`;
  }
  return p.width && p.height ? `${p.width} x ${p.height}` : "—";
}

/** What the Size column sorts by: cells, counting combo sudoku by its boards. */
export function sizeSortValue(p: Sized): number {
  if (p.puzzleType === COMBO_SUDOKU) {
    const boards = arrayLength(p.canonRepr?.subboards);
    if (boards) return boards * 81;
  }
  return (p.width ?? 0) * (p.height ?? 0);
}

export interface TypeCollectionGroup<P> {
  collectionName: string;
  puzzles: P[];
}

interface Groupable {
  title: string | null;
  srcCollectionName: string | null;
}

/**
 * One type's puzzles grouped by collection: collections by name (Uncategorized
 * last), puzzles by title within each, both case-insensitive.
 */
export function groupByCollection<P extends Groupable>(puzzles: P[]): TypeCollectionGroup<P>[] {
  const groups = new Map<string | null, P[]>();
  for (const p of puzzles) {
    const key = p.srcCollectionName ?? null;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(p);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => {
      if (a === null) return b === null ? 0 : 1;
      if (b === null) return -1;
      return lower(a).localeCompare(lower(b));
    })
    .map(([name, items]) => ({
      collectionName: name ?? "Uncategorized",
      puzzles: sortByTitle(items),
    }));
}

const lower = (s: string | null) => (s ?? "").toLowerCase();

function sortByTitle<P extends { title: string | null }>(puzzles: P[]): P[] {
  return [...puzzles].sort((a, b) => lower(a.title).localeCompare(lower(b.title)));
}

export interface CollectionTypeGroup<P> {
  typeId: number;
  puzzles: P[];
}

/**
 * One collection's puzzles grouped by type: types by id, puzzles by title within
 * each, case-insensitive (the collection-first view).
 */
export function groupByType<P extends { puzzleType: number; title: string | null }>(
  puzzles: P[],
): CollectionTypeGroup<P>[] {
  const groups = new Map<number, P[]>();
  for (const p of puzzles) {
    if (!groups.has(p.puzzleType)) groups.set(p.puzzleType, []);
    groups.get(p.puzzleType)!.push(p);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a - b)
    .map(([typeId, items]) => ({ typeId, puzzles: sortByTitle(items) }));
}
