/**
 * Double L-Ring (type 68) rules, shared by the board, progress and tests.
 *
 * L-Ring's arrows (`lRingRules.ts`) with two closed loops that may cross each other. A
 * crossing is a cell with all four segments; both lines go straight through it. A loop
 * may cross only the other loop, never itself. Arm lengths walk straight through
 * crossings (`armLength` already does: a crossing links on in the walking direction), so
 * `arrowState` and `satisfiedArrows` are L-Ring's.
 */
import { Edges, arrowState, isArrow } from "./lRingRules";

export type { Edges };

/** A segment: "h:r,c" joins (r, c)-(r, c+1); "v:r,c" joins (r, c)-(r+1, c). */
type Seg = string;

function on(e: Edges, key: Seg): boolean {
  const [r, c] = key.slice(2).split(",").map(Number);
  return key.startsWith("h:") ? e.h[r]?.[c] === 1 : e.v[r]?.[c] === 1;
}

/** The segment leaving (r, c) one step along (dr, dc). */
function segFrom(r: number, c: number, dr: number, dc: number): Seg {
  if (dr === 0) return `h:${r},${dc > 0 ? c : c - 1}`;
  return `v:${dr > 0 ? r : r - 1},${c}`;
}

const DIRS: [number, number][] = [[-1, 0], [0, 1], [1, 0], [0, -1]];

export function cellDegree(e: Edges, r: number, c: number): number {
  return DIRS.filter(([dr, dc]) => on(e, segFrom(r, c, dr, dc))).length;
}

/** A cell the lines can never make legal: 3 segments. */
export function isBadCell(e: Edges, r: number, c: number): boolean {
  return cellDegree(e, r, c) === 3;
}

export interface Strand {
  segments: Seg[];
  /** The strand returns to where it started. */
  closed: boolean;
  /** The strand goes through the same crossing on both axes. */
  selfCrossing: boolean;
}

/**
 * Trace every line, going straight through crossings (4 segments) and following the
 * other segment through a 2-segment cell. A strand stops at a cell with 1 or 3 segments.
 */
export function traceStrands(e: Edges, rows: number, cols: number): Strand[] {
  const all: Seg[] = [];
  e.h.forEach((row, r) => row.forEach((x, c) => { if (x === 1) all.push(`h:${r},${c}`); }));
  e.v.forEach((row, r) => row.forEach((x, c) => { if (x === 1) all.push(`v:${r},${c}`); }));
  const strandOf = new Map<Seg, number>();
  const strands: Strand[] = [];

  // Walk on from cell (r, c), entered moving (dr, dc), adding segments to `out`.
  const walk = (r: number, c: number, dr: number, dc: number, id: number, out: Seg[]): boolean => {
    for (let guard = 0; guard <= rows * cols * 4; guard++) {
      if (r < 0 || r >= rows || c < 0 || c >= cols) return false;
      const deg = cellDegree(e, r, c);
      let next: [number, number] | null = null;
      if (deg === 4) next = [dr, dc];
      else if (deg === 2) {
        next = DIRS.find(([ndr, ndc]) => !(ndr === -dr && ndc === -dc) && on(e, segFrom(r, c, ndr, ndc))) ?? null;
      }
      if (!next) return false;
      const ns = segFrom(r, c, next[0], next[1]);
      if (strandOf.get(ns) === id) return true; // back to the start: closed
      strandOf.set(ns, id);
      out.push(ns);
      r += next[0];
      c += next[1];
      dr = next[0];
      dc = next[1];
    }
    return false;
  };

  for (const start of all) {
    if (strandOf.has(start)) continue;
    const id = strands.length;
    strandOf.set(start, id);
    const [r, c] = start.slice(2).split(",").map(Number);
    const horizontal = start.startsWith("h:");
    const forward: Seg[] = [];
    // Forward leaves the start through its right/lower cell, moving right/down.
    const closed = horizontal
      ? walk(r, c + 1, 0, 1, id, forward)
      : walk(r + 1, c, 1, 0, id, forward);
    const backward: Seg[] = [];
    if (!closed) {
      if (horizontal) walk(r, c, 0, -1, id, backward);
      else walk(r, c, -1, 0, id, backward);
    }
    strands.push({ segments: [...backward.reverse(), start, ...forward], closed, selfCrossing: false });
  }

  // A crossing whose horizontal and vertical lines are the same strand.
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (cellDegree(e, r, c) !== 4) continue;
      const a = strandOf.get(segFrom(r, c, 0, 1));
      const b = strandOf.get(segFrom(r, c, 1, 0));
      if (a !== undefined && a === b) strands[a].selfCrossing = true;
    }
  }
  return strands;
}

/** Live error marks: bad cells, self-crossing closed loops, and too many loops. */
export interface DoubleLRingErrors {
  badCells: [number, number][];
  /** Segments of loops drawn red. */
  badSegments: Set<Seg>;
}

export function doubleLRingErrors(cells: number[][], e: Edges): DoubleLRingErrors {
  const rows = cells.length;
  const cols = cells[0]?.length ?? 0;
  const badCells: [number, number][] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) if (isBadCell(e, r, c)) badCells.push([r, c]);
  const strands = traceStrands(e, rows, cols);
  const badSegments = new Set<Seg>();
  for (const s of strands) if (s.closed && s.selfCrossing) s.segments.forEach((x) => badSegments.add(x));
  if (strands.length > 2 && strands.every((s) => s.closed)) {
    strands.forEach((s) => s.segments.forEach((x) => badSegments.add(x)));
  }
  return { badCells, badSegments };
}

/**
 * Solved: every cell has 0, 2 or 4 segments, no arrow cell is a crossing, the lines form
 * exactly two closed loops, each crossing joins the two different loops, and every arrow
 * is ok.
 */
export function validateDoubleLRing(cells: number[][], e: Edges): boolean {
  const rows = cells.length;
  const cols = cells[0]?.length ?? 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const d = cellDegree(e, r, c);
      if (d === 1 || d === 3) return false;
      if (isArrow(cells[r][c]) && arrowState(cells, e, r, c) !== "ok") return false;
    }
  }
  const strands = traceStrands(e, rows, cols);
  return strands.length === 2 && strands.every((s) => s.closed && !s.selfCrossing);
}
