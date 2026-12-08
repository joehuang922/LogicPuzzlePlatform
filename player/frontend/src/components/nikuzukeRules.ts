// Nikuzuke (type 54) rules, shared by the board, editor, extractor and progress calculator.
// The Android engine (NikuzukeEngine / NikuzukeAuthoring) ports these functions.
//
// A block is a connected group of cells, joined through orthogonal neighbours with no
// border between them and through skeleton segments (any 8-way step of a skeleton path).
// Every block holds one clue equal to its size; two diagonal segments through one corner
// cross, and their cells must be in different blocks; no border lies inside a block.
import { NikuzukeCanon } from "../types/canon";

export type Cell = [number, number];
/** One skeleton step, its ends in reading order. */
export type Segment = [Cell, Cell];

export interface Walls {
  // (rows-1) x cols: 1 = border between (r,c) and (r+1,c)
  h: number[][];
  // rows x (cols-1): 1 = border between (r,c) and (r,c+1)
  v: number[][];
}

export interface NikuzukeProblem {
  message: string;
  cells: Cell[];
}

export const rowsOf = (canon: NikuzukeCanon) => canon.cells.length;
export const colsOf = (canon: NikuzukeCanon) => canon.cells[0]?.length ?? 0;

const before = (a: Cell, b: Cell) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);

/** A segment's ends in reading order. */
export function normSegment(a: Cell, b: Cell): Segment {
  return before(a, b) ? [[a[0], a[1]], [b[0], b[1]]] : [[b[0], b[1]], [a[0], a[1]]];
}

export const segmentKey = ([a, b]: Segment) => `${a[0]},${a[1]}-${b[0]},${b[1]}`;

/** Two different cells that are 8-neighbours. */
export function isStep(a: Cell, b: Cell): boolean {
  const dr = Math.abs(a[0] - b[0]);
  const dc = Math.abs(a[1] - b[1]);
  return dr <= 1 && dc <= 1 && dr + dc > 0;
}

const onBoard = (rows: number, cols: number, [r, c]: Cell) =>
  Number.isInteger(r) && Number.isInteger(c) && r >= 0 && c >= 0 && r < rows && c < cols;

/** The distinct valid segments of every skeleton (steps off the board or not 8-way are skipped). */
export function segmentsOf(canon: NikuzukeCanon): Segment[] {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  const seen = new Map<string, Segment>();
  for (const path of canon.skeletons) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      if (!onBoard(rows, cols, a) || !onBoard(rows, cols, b) || !isStep(a, b)) continue;
      const s = normSegment(a, b);
      seen.set(segmentKey(s), s);
    }
  }
  return [...seen.values()];
}

/** The corner a diagonal segment passes through, as "r,c" of the corner's lower-right cell; null for orthogonal ones. */
export function cornerOf([a, b]: Segment): string | null {
  if (a[0] === b[0] || a[1] === b[1]) return null;
  return `${Math.max(a[0], b[0])},${Math.max(a[1], b[1])}`;
}

/** Pairs of segments that cross (the two diagonals through one corner). */
export function crossingsOf(segments: Segment[]): [Segment, Segment][] {
  const byCorner = new Map<string, Segment[]>();
  for (const s of segments) {
    const k = cornerOf(s);
    if (k === null) continue;
    byCorner.set(k, [...(byCorner.get(k) ?? []), s]);
  }
  return [...byCorner.values()].filter((l) => l.length === 2).map((l) => [l[0], l[1]]);
}

/** Union-find over cell indices. */
class DSU {
  parent: number[];
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i);
  }
  find(x: number): number {
    while (this.parent[x] !== x) {
      this.parent[x] = this.parent[this.parent[x]];
      x = this.parent[x];
    }
    return x;
  }
  union(a: number, b: number) {
    this.parent[this.find(a)] = this.find(b);
  }
}

export function emptyWalls(rows: number, cols: number): Walls {
  return {
    h: Array.from({ length: Math.max(rows - 1, 0) }, () => Array(cols).fill(0)),
    v: Array.from({ length: rows }, () => Array(Math.max(cols - 1, 0)).fill(0)),
  };
}

/** Borders from the player's values: "h:r,c" / "v:r,c" -> 1. */
export function fromValues(canon: NikuzukeCanon, values: Record<string, number>): Walls {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  const w = emptyWalls(rows, cols);
  for (const [key, val] of Object.entries(values)) {
    if (val !== 1) continue;
    const kind = key.slice(0, 2);
    const [r, c] = key.slice(2).split(",").map(Number);
    if (kind === "h:" && r >= 0 && r < rows - 1 && c >= 0 && c < cols) w.h[r][c] = 1;
    if (kind === "v:" && r >= 0 && r < rows && c >= 0 && c < cols - 1) w.v[r][c] = 1;
  }
  return w;
}

export function toValues(walls: Walls): Record<string, number> {
  const values: Record<string, number> = {};
  walls.h.forEach((row, r) => row.forEach((x, c) => { if (x === 1) values[`h:${r},${c}`] = 1; }));
  walls.v.forEach((row, r) => row.forEach((x, c) => { if (x === 1) values[`v:${r},${c}`] = 1; }));
  return values;
}

/** Block id per cell (ids are 0..n-1 in reading order of each block's first cell). */
export function blockIds(canon: NikuzukeCanon, walls: Walls): number[][] {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  const dsu = new DSU(rows * cols);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (c + 1 < cols && walls.v[r]?.[c] !== 1) dsu.union(r * cols + c, r * cols + c + 1);
      if (r + 1 < rows && walls.h[r]?.[c] !== 1) dsu.union(r * cols + c, (r + 1) * cols + c);
    }
  }
  for (const [a, b] of segmentsOf(canon)) dsu.union(a[0] * cols + a[1], b[0] * cols + b[1]);
  const ids = new Map<number, number>();
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => {
      const root = dsu.find(r * cols + c);
      if (!ids.has(root)) ids.set(root, ids.size);
      return ids.get(root)!;
    })
  );
}

export interface BlockInfo {
  cells: Cell[];
  clues: number[];
  /** Both segments of a crossing lie in this block. */
  crossing: boolean;
  /** A drawn border separates two cells of this block. */
  innerWall: boolean;
}

export function blockInfos(canon: NikuzukeCanon, walls: Walls): { ids: number[][]; blocks: BlockInfo[] } {
  const ids = blockIds(canon, walls);
  const blocks: BlockInfo[] = [];
  const get = (id: number) => (blocks[id] ??= { cells: [], clues: [], crossing: false, innerWall: false });
  ids.forEach((row, r) =>
    row.forEach((id, c) => {
      const b = get(id);
      b.cells.push([r, c]);
      if (canon.cells[r][c] > 0) b.clues.push(canon.cells[r][c]);
    })
  );
  walls.h.forEach((row, r) => row.forEach((x, c) => { if (x === 1 && ids[r][c] === ids[r + 1]?.[c]) get(ids[r][c]).innerWall = true; }));
  walls.v.forEach((row, r) => row.forEach((x, c) => { if (x === 1 && ids[r][c] === ids[r]?.[c + 1]) get(ids[r][c]).innerWall = true; }));
  for (const [s, t] of crossingsOf(segmentsOf(canon))) {
    if (ids[s[0][0]][s[0][1]] === ids[t[0][0]][t[0][1]]) get(ids[s[0][0]][s[0][1]]).crossing = true;
  }
  return { ids, blocks };
}

export const isValidBlock = (b: BlockInfo) =>
  b.clues.length === 1 && b.clues[0] === b.cells.length && !b.crossing && !b.innerWall;

/** Solved: every block valid. */
export function validateNikuzuke(canon: NikuzukeCanon, walls: Walls): boolean {
  const { blocks } = blockInfos(canon, walls);
  return blocks.length > 0 && blocks.every(isValidBlock);
}

/**
 * Errors: On. Cells of settled blocks (at most one clue: no border still to come can fix
 * them) that break a rule: no clue, size not the clue, a crossing or a border inside.
 * Keys "r,c".
 */
export function brokenCells(canon: NikuzukeCanon, walls: Walls): Set<string> {
  const out = new Set<string>();
  for (const b of blockInfos(canon, walls).blocks) {
    if (b.clues.length <= 1 && !isValidBlock(b)) for (const [r, c] of b.cells) out.add(`${r},${c}`);
  }
  return out;
}

/** Cells in valid blocks over all cells, 0-100. */
export function nikuzukeProgress(canon: NikuzukeCanon, walls: Walls): number {
  const total = rowsOf(canon) * colsOf(canon);
  if (total === 0) return 0;
  let counted = 0;
  for (const b of blockInfos(canon, walls).blocks) if (isValidBlock(b)) counted += b.cells.length;
  return (counted / total) * 100;
}

/** Skeleton id per cell a skeleton passes through ("r,c" -> id), for the format checks. */
export function skeletonGroups(canon: NikuzukeCanon): Map<string, number> {
  const segments = segmentsOf(canon);
  const index = new Map<string, number>();
  const idx = ([r, c]: Cell) => {
    const k = `${r},${c}`;
    if (!index.has(k)) index.set(k, index.size);
    return index.get(k)!;
  };
  for (const [a, b] of segments) { idx(a); idx(b); }
  const dsu = new DSU(index.size);
  for (const [a, b] of segments) dsu.union(idx(a), idx(b));
  const out = new Map<string, number>();
  for (const [k, i] of index) out.set(k, dsu.find(i));
  return out;
}

const label = ([r, c]: Cell) => `R${r + 1}C${c + 1}`;

/** Format problems: a hard block on saving, mirrored by the API's semanticChecks[54]. */
export function nikuzukeFormatProblems(canon: NikuzukeCanon): NikuzukeProblem[] {
  const problems: NikuzukeProblem[] = [];
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  canon.cells.forEach((row, r) => {
    if (row.length !== cols) problems.push({ message: `Row ${r + 1} has ${row.length} cells, not ${cols}`, cells: [] });
    row.forEach((v, c) => {
      if (!Number.isInteger(v) || v < 0) problems.push({ message: `R${r + 1}C${c + 1}: ${v} is not a clue`, cells: [[r, c]] });
    });
  });
  const seen = new Set<string>();
  canon.skeletons.forEach((path, i) => {
    if (path.length < 2) problems.push({ message: `Skeleton ${i + 1} has fewer than two cells`, cells: [] });
    path.forEach((p) => {
      if (!onBoard(rows, cols, p)) problems.push({ message: `Skeleton ${i + 1} leaves the board at ${label(p)}`, cells: [] });
    });
    for (let j = 1; j < path.length; j++) {
      const a = path[j - 1];
      const b = path[j];
      if (!isStep(a, b)) {
        problems.push({ message: `Skeleton ${i + 1} jumps from ${label(a)} to ${label(b)}`, cells: [a, b].filter((p) => onBoard(rows, cols, p)) });
        continue;
      }
      const k = segmentKey(normSegment(a, b));
      if (seen.has(k)) problems.push({ message: `The segment ${label(a)}-${label(b)} is drawn twice`, cells: [a, b] });
      seen.add(k);
    }
  });
  if (problems.length > 0) return problems;

  const groups = skeletonGroups(canon);
  for (const [s, t] of crossingsOf(segmentsOf(canon))) {
    if (groups.get(`${s[0][0]},${s[0][1]}`) === groups.get(`${t[0][0]},${t[0][1]}`)) {
      problems.push({ message: `A skeleton crosses itself at ${label(s[0])}-${label(s[1])}`, cells: [...s, ...t] });
    }
  }
  const cluesBy = new Map<number, Cell[]>();
  for (const [k, g] of groups) {
    const [r, c] = k.split(",").map(Number);
    if (canon.cells[r][c] > 0) cluesBy.set(g, [...(cluesBy.get(g) ?? []), [r, c]]);
  }
  for (const clues of cluesBy.values()) {
    if (clues.length > 1) problems.push({ message: `One skeleton passes through ${clues.length} clues (${clues.map(label).join(", ")})`, cells: clues });
  }
  return problems;
}

/** Misread warnings: suspicious but saveable once overridden. */
export function nikuzukeWarnings(canon: NikuzukeCanon): NikuzukeProblem[] {
  const out: NikuzukeProblem[] = [];
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  let sum = 0;
  let count = 0;
  for (const row of canon.cells) for (const v of row) if (v > 0) { sum += v; count++; }
  if (count === 0) return [{ message: "No clues", cells: [] }];
  if (sum !== rows * cols) out.push({ message: `The clues add up to ${sum}, not the ${rows * cols} cells of the board`, cells: [] });
  const groups = skeletonGroups(canon);
  const sizes = new Map<number, number>();
  for (const g of groups.values()) sizes.set(g, (sizes.get(g) ?? 0) + 1);
  for (const [k, g] of groups) {
    const [r, c] = k.split(",").map(Number);
    const v = canon.cells[r][c];
    if (v > 0 && v < sizes.get(g)!) {
      out.push({ message: `${label([r, c])}: ${v} is smaller than its skeleton's ${sizes.get(g)} cells`, cells: [[r, c]] });
    }
  }
  return out;
}

/**
 * Write segments as paths, as few as the greedy walk gives: each walk starts at the
 * reading-order first cell with an odd number of unused segments (else the first with any)
 * and steps to the reading-order first unused neighbour until stuck. The parser and the
 * Android authoring use the same walk, so the same segments always give the same canon.
 */
export function segmentsToPaths(segments: Segment[]): Cell[][] {
  const adj = new Map<string, Cell[]>();
  const used = new Set<string>();
  const add = (a: Cell, b: Cell) => {
    const k = `${a[0]},${a[1]}`;
    adj.set(k, [...(adj.get(k) ?? []), b]);
  };
  const uniq = new Map<string, Segment>();
  for (const [a, b] of segments) {
    const s = normSegment(a, b);
    uniq.set(segmentKey(s), s);
  }
  for (const [a, b] of uniq.values()) { add(a, b); add(b, a); }
  for (const list of adj.values()) list.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const cells: Cell[] = [...adj.keys()].map((k) => k.split(",").map(Number) as Cell).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const free = (cell: Cell) => adj.get(`${cell[0]},${cell[1]}`)!.filter((n) => !used.has(segmentKey(normSegment(cell, n))));
  const paths: Cell[][] = [];
  for (;;) {
    const start = cells.find((c) => free(c).length % 2 === 1) ?? cells.find((c) => free(c).length > 0);
    if (!start) break;
    const path: Cell[] = [start];
    let cur = start;
    for (;;) {
      const next = free(cur)[0];
      if (!next) break;
      used.add(segmentKey(normSegment(cur, next)));
      path.push(next);
      cur = next;
    }
    paths.push(path);
  }
  return paths;
}

/** Toggle one segment (add if absent, remove if present) and rewrite the paths. */
export function toggleSegment(canon: NikuzukeCanon, a: Cell, b: Cell): NikuzukeCanon {
  const s = normSegment(a, b);
  const k = segmentKey(s);
  const segs = segmentsOf(canon);
  const has = segs.some((t) => segmentKey(t) === k);
  return { ...canon, skeletons: segmentsToPaths(has ? segs.filter((t) => segmentKey(t) !== k) : [...segs, s]) };
}
