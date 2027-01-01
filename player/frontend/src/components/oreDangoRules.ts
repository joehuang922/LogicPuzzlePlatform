import { OreDangoCanon } from "../types/canon";

// Circle states: 0 = unset (white), 1 = black, 2 = dot (marked white).
export const UNSET = 0;
export const BLACK = 1;
export const DOT = 2;

export type Point = [number, number];
export type Link = [number, number, number, number];

export interface OreDangoProblem {
  message: string;
  /** Lattice points to mark, [row, col]. */
  cells: Point[];
}

export const rowsOf = (canon: OreDangoCanon) => canon.circles.length;
export const colsOf = (canon: OreDangoCanon) => canon.circles[0]?.length ?? 0;
const label = ([r, c]: Point) => `R${r + 1}C${c + 1}`;
const key = ([r, c]: Point) => `${r},${c}`;

/** The link with its first end first in reading order. */
export function normLink(a: Point, b: Point): Link {
  return a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1]) ? [a[0], a[1], b[0], b[1]] : [b[0], b[1], a[0], a[1]];
}

const sameLink = (x: number[], y: number[]) => x.every((v, i) => v === y[i]);

/** Unit step of a straight link (across, down or 45°), or null when it isn't straight or has no length. */
export function stepOf(a: Point, b: Point): Point | null {
  const dr = b[0] - a[0];
  const dc = b[1] - a[1];
  if (dr === 0 && dc === 0) return null;
  if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) return null;
  return [Math.sign(dr), Math.sign(dc)];
}

/** Every lattice point a straight link visits, ends included; empty when it isn't straight. */
export function pointsOf(link: number[]): Point[] {
  const a: Point = [link[0], link[1]];
  const b: Point = [link[2], link[3]];
  const step = stepOf(a, b);
  if (!step) return [];
  const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
  return Array.from({ length: n + 1 }, (_, i) => [a[0] + step[0] * i, a[1] + step[1] * i] as Point);
}

const onBoard = (canon: OreDangoCanon, [r, c]: Point) => canon.circles[r]?.[c] !== undefined;
const isCircle = (canon: OreDangoCanon, [r, c]: Point) => canon.circles[r]?.[c] === 1;

/** Problems that keep the canon from being an Ore Dango board; the API rejects them too. */
export function oreDangoFormatProblems(canon: OreDangoCanon): OreDangoProblem[] {
  const problems: OreDangoProblem[] = [];
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  if (rows === 0 || cols === 0 || canon.circles.some((row) => row.length !== cols)) {
    return [{ message: "The circles grid isn't rectangular", cells: [] }];
  }
  if (canon.clues.length !== rows || canon.clues.some((row) => row.length !== cols)) {
    return [{ message: `The numbers grid isn't ${rows}x${cols} like the circles`, cells: [] }];
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (canon.clues[r][c] >= 0 && canon.circles[r][c] !== 1) {
        problems.push({ message: `Number ${canon.clues[r][c]} at ${label([r, c])} has no circle`, cells: [[r, c]] });
      }
    }
  }

  const degree = new Map<string, number>();
  const seenLinks: number[][] = [];
  const usedSteps = new Map<string, number>();
  const good: number[][] = [];
  canon.links.forEach((link) => {
    const a: Point = [link[0], link[1]];
    const b: Point = [link[2], link[3]];
    const name = `Line ${label(a)}–${label(b)}`;
    const inside = (p: Point) => onBoard(canon, p);
    if (!inside(a) || !inside(b)) {
      problems.push({ message: `${name} leaves the board`, cells: [a, b].filter(inside) });
      return;
    }
    if (!stepOf(a, b)) {
      problems.push({ message: `${name} isn't across, down or at 45°`, cells: [a, b] });
      return;
    }
    const pts = pointsOf(link);
    const through = pts.slice(1, -1).filter((p) => isCircle(canon, p));
    if (through.length) {
      problems.push({ message: `${name} passes through the circle at ${label(through[0])}`, cells: through });
      return;
    }
    const norm = normLink(a, b);
    if (seenLinks.some((l) => sameLink(l, norm))) {
      problems.push({ message: `${name} is drawn twice`, cells: [a, b] });
      return;
    }
    seenLinks.push(norm);
    for (let i = 0; i + 1 < pts.length; i++) {
      const s = normLink(pts[i], pts[i + 1]).join(",");
      if (usedSteps.has(s)) {
        problems.push({ message: `${name} overlaps another line`, cells: [a, b] });
        return;
      }
      usedSteps.set(s, 1);
    }
    good.push(norm);
    for (const p of [a, b]) degree.set(key(p), (degree.get(key(p)) ?? 0) + 1);
  });

  for (const [k, d] of degree) {
    const p = k.split(",").map(Number) as Point;
    if (d > 2) {
      const what = isCircle(canon, p) ? "circle" : "empty point";
      problems.push({ message: `The ${what} at ${label(p)} has ${d} lines (a skewer can't branch)`, cells: [p] });
    } else if (d === 1 && !isCircle(canon, p)) {
      problems.push({ message: `The line to the empty point ${label(p)} stops there (it must go on to a circle)`, cells: [p] });
    }
  }
  if ([...degree.values()].some((d) => d > 2)) return problems;

  for (const group of components(canon, good)) {
    const edges = good.filter((l) => group.some((p) => p[0] === l[0] && p[1] === l[1])).length;
    if (edges >= group.length) {
      problems.push({ message: `The skewer through ${label(group[0])} closes into a loop`, cells: group });
      continue;
    }
    const numbers = new Set(group.map(([r, c]) => canon.clues[r][c]).filter((v) => v >= 0));
    if (numbers.size > 1) {
      problems.push({
        message: `The skewer through ${label(group[0])} has different numbers (${[...numbers].join(", ")})`,
        cells: group.filter(([r, c]) => canon.clues[r][c] >= 0),
      });
    }
  }
  return problems;
}

/** Overridable misreads: no numbers at all, or a number larger than its skewer. */
export function oreDangoWarnings(canon: OreDangoCanon): OreDangoProblem[] {
  if (oreDangoFormatProblems(canon).length) return [];
  const warnings: OreDangoProblem[] = [];
  if (!canon.clues.some((row) => row.some((v) => v >= 0))) warnings.push({ message: "No numbers", cells: [] });
  for (const skewer of skewersOf(canon)) {
    for (const p of skewer) {
      const n = canon.clues[p[0]][p[1]];
      if (n > skewer.length) {
        warnings.push({ message: `Number ${n} at ${label(p)} is more than its skewer's ${skewer.length} circles`, cells: [p] });
      }
    }
  }
  return warnings;
}

/**
 * Circles, and the empty points where a line bends, grouped by the given links: each group
 * in reading order, groups by their first point.
 */
function components(canon: OreDangoCanon, links: number[][]): Point[][] {
  const adj = adjacency(canon, links);
  const nodes: Point[] = [];
  canon.circles.forEach((row, r) => row.forEach((v, c) => { if (v === 1 || adj.has(key([r, c]))) nodes.push([r, c]); }));
  const seen = new Set<string>();
  const groups: Point[][] = [];
  for (const p of nodes) {
    if (seen.has(key(p))) continue;
    const group: Point[] = [];
    const stack = [p];
    seen.add(key(p));
    while (stack.length) {
      const q = stack.pop()!;
      group.push(q);
      for (const n of adj.get(key(q)) ?? []) {
        if (!seen.has(key(n))) { seen.add(key(n)); stack.push(n); }
      }
    }
    group.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    groups.push(group);
  }
  return groups;
}

function adjacency(canon: OreDangoCanon, links: number[][]): Map<string, Point[]> {
  const adj = new Map<string, Point[]>();
  for (const l of links) {
    const a: Point = [l[0], l[1]];
    const b: Point = [l[2], l[3]];
    if (!onBoard(canon, a) || !onBoard(canon, b)) continue;
    adj.set(key(a), [...(adj.get(key(a)) ?? []), b]);
    adj.set(key(b), [...(adj.get(key(b)) ?? []), a]);
  }
  return adj;
}

/** Every circle, in reading order. */
export function circlesOf(canon: OreDangoCanon): Point[] {
  const out: Point[] = [];
  canon.circles.forEach((row, r) => row.forEach((v, c) => { if (v === 1) out.push([r, c]); }));
  return out;
}

/**
 * Each skewer as its circles in order along the line, from the end that comes first in
 * reading order; bends on empty points are left out. Only meaningful without format problems (no branches, no loops).
 */
export function skewersOf(canon: OreDangoCanon): Point[][] {
  const adj = adjacency(canon, canon.links);
  const paths = components(canon, canon.links).map((group) => {
    const start = group.find((p) => (adj.get(key(p))?.length ?? 0) <= 1) ?? group[0];
    const path: Point[] = [start];
    const seen = new Set([key(start)]);
    for (;;) {
      const next = (adj.get(key(path[path.length - 1])) ?? []).find((n) => !seen.has(key(n)));
      if (!next) break;
      seen.add(key(next));
      path.push(next);
    }
    return path.filter((p) => isCircle(canon, p));
  });
  return paths.filter((path) => path.length > 0);
}

/** Every sequence the "no three alike" rule runs along: skewers, then rows, then columns. */
export function sequencesOf(canon: OreDangoCanon): Point[][] {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  const circles = circlesOf(canon);
  return [
    ...skewersOf(canon),
    ...Array.from({ length: rows }, (_, r) => circles.filter((p) => p[0] === r)),
    ...Array.from({ length: cols }, (_, c) => circles.filter((p) => p[1] === c).sort((x, y) => x[0] - y[0])),
  ];
}

/** A states grid from "col,row" user values (circles only). */
export function fromValues(canon: OreDangoCanon, values: Record<string, number>): number[][] {
  const states = canon.circles.map((row) => row.map(() => UNSET));
  for (const [k, v] of Object.entries(values)) {
    const [c, r] = k.split(",").map(Number);
    if (canon.circles[r]?.[c] === 1 && (v === BLACK || v === DOT)) states[r][c] = v;
  }
  return states;
}

/** "col,row" user values from a states grid; unset circles are left out. */
export function toValues(states: number[][]): Record<string, number> {
  const values: Record<string, number> = {};
  states.forEach((row, r) => row.forEach((s, c) => { if (s !== UNSET) values[`${c},${r}`] = s; }));
  return values;
}

/** The next state on a tap: white → black → dot → white, or backward. */
export function cycleState(state: number, dir: 1 | -1): number {
  return (state + dir + 3) % 3;
}

export interface OreDangoErrors {
  /** Numbered circles ("r,c") whose skewer already breaks the number. */
  clues: Set<string>;
  /** Circles ("r,c") in three blacks or three dots in a row. */
  cells: Set<string>;
}

/**
 * What "Errors On" marks: a number whose skewer is over it, or has no unset circle left
 * and is under it; three black or three dotted circles in a row along a skewer, row or
 * column (rows and columns skip empty points).
 */
export function oreDangoErrors(canon: OreDangoCanon, states: number[][]): OreDangoErrors {
  const clues = new Set<string>();
  const cells = new Set<string>();
  for (const skewer of skewersOf(canon)) {
    const black = skewer.filter(([r, c]) => states[r][c] === BLACK).length;
    const open = skewer.some(([r, c]) => states[r][c] === UNSET);
    for (const p of skewer) {
      const n = canon.clues[p[0]][p[1]];
      if (n >= 0 && (black > n || (!open && black !== n))) clues.add(key(p));
    }
  }
  for (const seq of sequencesOf(canon)) {
    for (let i = 0; i + 2 < seq.length; i++) {
      const trio = seq.slice(i, i + 3);
      const s = trio.map(([r, c]) => states[r][c]);
      if (s[0] !== UNSET && s.every((v) => v === s[0])) trio.forEach((p) => cells.add(key(p)));
    }
  }
  return { clues, cells };
}

/** True when the black circles solve the board. Unset and dot are both white. */
export function validateOreDango(canon: OreDangoCanon, states: number[][]): boolean {
  if (circlesOf(canon).length === 0 || oreDangoFormatProblems(canon).length) return false;
  const black = (p: Point) => states[p[0]]?.[p[1]] === BLACK;
  for (const skewer of skewersOf(canon)) {
    const count = skewer.filter(black).length;
    if (skewer.some(([r, c]) => canon.clues[r][c] >= 0 && canon.clues[r][c] !== count)) return false;
  }
  for (const seq of sequencesOf(canon)) {
    for (let i = 0; i + 2 < seq.length; i++) {
      const b = seq.slice(i, i + 3).map(black);
      if (b[0] === b[1] && b[1] === b[2]) return false;
    }
  }
  return true;
}

/** Percentage of circles painted black or dotted. */
export function oreDangoProgress(canon: OreDangoCanon, values: Record<string, number>): number {
  const total = circlesOf(canon).length;
  if (total === 0) return 0;
  const decided = fromValues(canon, values).flat().filter((s) => s !== UNSET).length;
  return (decided / total) * 100;
}

// -- editing --------------------------------------------------------------

/** A blank lattice: every point a circle, no numbers, no lines. */
export function emptyBoard(rows: number, cols: number): OreDangoCanon {
  return {
    circles: Array.from({ length: rows }, () => Array(cols).fill(1)),
    clues: Array.from({ length: rows }, () => Array(cols).fill(-1)),
    links: [],
  };
}

/** Largest number the editor cycles a circle through. */
export const MAX_EDIT_CLUE = 9;

/**
 * The point's next state: empty → circle → 0 → 1 → … → 9 → empty. Emptying a point
 * drops the lines ending at it.
 */
export function cyclePoint(canon: OreDangoCanon, r: number, c: number): OreDangoCanon {
  const circle = canon.circles[r][c] === 1;
  const clue = canon.clues[r][c];
  const circles = canon.circles.map((row) => [...row]);
  const clues = canon.clues.map((row) => [...row]);
  let links = canon.links;
  if (!circle) {
    circles[r][c] = 1;
    clues[r][c] = -1;
  } else if (clue < MAX_EDIT_CLUE) {
    clues[r][c] = clue + 1;
  } else {
    circles[r][c] = 0;
    clues[r][c] = -1;
    links = links.filter((l) => !((l[0] === r && l[1] === c) || (l[2] === r && l[3] === c)));
  }
  return { circles, clues, links };
}

/**
 * Add the line from a to b, or remove it if it's there. Unchanged unless it is straight.
 * Either end may be an empty point, where the line bends into the next one.
 */
export function toggleLink(canon: OreDangoCanon, a: Point, b: Point): OreDangoCanon {
  if (!stepOf(a, b) || !onBoard(canon, a) || !onBoard(canon, b)) return canon;
  const norm = normLink(a, b);
  const has = canon.links.some((l) => sameLink(l, norm));
  const links = has ? canon.links.filter((l) => !sameLink(l, norm)) : [...canon.links, norm];
  return { ...canon, links: sortLinks(links) };
}

export function sortLinks(links: number[][]): number[][] {
  return [...links].sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || x[3] - y[3]);
}

/** The board resized to rows x cols from the top-left, dropping what no longer fits. */
export function resize(canon: OreDangoCanon, rows: number, cols: number): OreDangoCanon {
  const at = (grid: number[][], r: number, c: number, fill: number) => grid[r]?.[c] ?? fill;
  return {
    circles: Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => at(canon.circles, r, c, 1))),
    clues: Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => at(canon.clues, r, c, -1))),
    links: canon.links.filter((l) => l[0] < rows && l[2] < rows && l[1] < cols && l[3] < cols),
  };
}
