import { FakeArrowAnswer, FakeArrowCanon } from "../types/canon";
import { Loop, computeRooms, degrees, dims, emptyLoop, isSingleLoop, wallBelow, wallRight } from "./countryRoadRules";

// Fake Arrow shares Country Road's walls format and loop representation, and its player
// values: "h:r,c" / "v:r,c" loop segments and "m:r,c" for the tap cycle. On an arrow cell
// "m" 1 is a black (fake) arrow and 2 a • (true); on a plain cell 1 is × and 2 is •.
export { dims, emptyLoop, isSingleLoop, wallBelow, wallRight };
export type { Loop };

export const NONE = 0;
export const SHADED = 1; // black arrow on an arrow cell, × on a plain cell
export const DOT = 2;

/** Row / column step of each arrow code: 1 up, 2 right, 3 down, 4 left. */
export const STEP: Record<number, [number, number]> = { 1: [-1, 0], 2: [0, 1], 3: [1, 0], 4: [0, -1] };

export interface FakeArrowProblem {
  message: string;
  r: number;
  c: number;
}

export function isArrow(canon: FakeArrowCanon, r: number, c: number): boolean {
  return (canon.cells[r]?.[c] ?? 0) >= 1 && canon.cells[r][c] <= 4;
}

export function rooms(canon: FakeArrowCanon): { ids: number[][]; count: number } {
  return computeRooms(canon);
}

/** Whether a loop segment joins (r, c) to its neighbour (r + dr, c + dc). */
export function hasSegment(loop: Loop, r: number, c: number, dr: number, dc: number): boolean {
  if (dr === 0) return loop.h[r]?.[Math.min(c, c + dc)] === 1;
  return loop.v[Math.min(r, r + dr)]?.[c] === 1;
}

/** The loop and marks held in player values. */
export function fromValues(
  rows: number,
  cols: number,
  values: Record<string, number>
): { loop: Loop; marks: number[][] } {
  const loop = emptyLoop(rows, cols);
  const marks = Array.from({ length: rows }, () => Array(cols).fill(NONE));
  for (const [key, val] of Object.entries(values)) {
    const kind = key.slice(0, 2);
    const [r, c] = key.slice(2).split(",").map(Number);
    if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0) continue;
    if (kind === "h:" && r < rows && c < cols - 1 && val === 1) loop.h[r][c] = 1;
    else if (kind === "v:" && r < rows - 1 && c < cols && val === 1) loop.v[r][c] = 1;
    else if (kind === "m:" && r < rows && c < cols && (val === SHADED || val === DOT)) marks[r][c] = val;
  }
  return { loop, marks };
}

export function toValues(loop: Loop, marks: number[][]): Record<string, number> {
  const values: Record<string, number> = {};
  loop.h.forEach((row, r) => row.forEach((x, c) => x === 1 && (values[`h:${r},${c}`] = 1)));
  loop.v.forEach((row, r) => row.forEach((x, c) => x === 1 && (values[`v:${r},${c}`] = 1)));
  marks.forEach((row, r) => row.forEach((m, c) => m !== NONE && (values[`m:${r},${c}`] = m)));
  return values;
}

/** Painted (fake) arrows: arrow cells whose mark is SHADED. */
export function fakesOf(canon: FakeArrowCanon, marks: number[][]): number[][] {
  return canon.cells.map((row, r) => row.map((_, c) => (isArrow(canon, r, c) && marks[r]?.[c] === SHADED ? 1 : 0)));
}

/** The answer JSON for player values. */
export function toAnswer(canon: FakeArrowCanon, values: Record<string, number>): FakeArrowAnswer {
  const { rows, cols } = dims(canon);
  const { loop, marks } = fromValues(rows, cols, values);
  const fakes = fakesOf(canon, marks);
  return {
    edges: loop,
    fakes,
    marks: marks.map((row, r) => row.map((m, c) => (fakes[r][c] === 1 ? NONE : m))),
  };
}

/**
 * For each cell on a closed single loop, the direction the loop leaves it in when walked
 * one way round (as [dr, dc]); null off the loop. Walking the other way flips every step.
 * Returns null when the segments aren't one closed loop.
 */
export function loopHeadings(canon: FakeArrowCanon, loop: Loop): ([number, number] | null)[][] | null {
  const { rows, cols } = dims(canon);
  if (!isSingleLoop(rows, cols, loop)) return null;
  const out: ([number, number] | null)[][] = Array.from({ length: rows }, () => Array(cols).fill(null));
  let start: [number, number] | null = null;
  for (let r = 0; r < rows && !start; r++) {
    for (let c = 0; c < cols && !start; c++) {
      if ([1, 2, 3, 4].some((d) => hasSegment(loop, r, c, ...STEP[d]))) start = [r, c];
    }
  }
  if (!start) return null;
  let [r, c] = start;
  let from: [number, number] | null = null;
  for (;;) {
    const dir = [1, 2, 3, 4]
      .map((d) => STEP[d])
      .find(([dr, dc]) => hasSegment(loop, r, c, dr, dc) && !(from && from[0] === -dr && from[1] === -dc))!;
    out[r][c] = dir;
    r += dir[0];
    c += dir[1];
    from = dir;
    if (r === start[0] && c === start[1]) return out;
  }
}

/**
 * How the loop meets each arrow, walked the way `loopHeadings` goes: +1 the loop passes it
 * straight in its direction, -1 straight against it, 0 it misses, turns in or crosses it.
 */
export function arrowSigns(canon: FakeArrowCanon, loop: Loop): number[][] | null {
  const heads = loopHeadings(canon, loop);
  if (!heads) return null;
  return canon.cells.map((row, r) =>
    row.map((a, c) => {
      const head = heads[r][c];
      if (!isArrow(canon, r, c) || !head) return 0;
      const [dr, dc] = STEP[a];
      const straight = hasSegment(loop, r, c, dr, dc) && hasSegment(loop, r, c, -dr, -dc);
      if (!straight) return 0;
      return head[0] === dr && head[1] === dc ? 1 : -1;
    })
  );
}

/** Pairs of orthogonally adjacent painted arrows, each cell as "r,c". */
function adjacentFakes(fakes: number[][]): Set<string> {
  const out = new Set<string>();
  fakes.forEach((row, r) =>
    row.forEach((f, c) => {
      if (f !== 1) return;
      if (fakes[r + 1]?.[c] === 1) out.add(`${r},${c}`).add(`${r + 1},${c}`);
      if (row[c + 1] === 1) out.add(`${r},${c}`).add(`${r},${c + 1}`);
    })
  );
  return out;
}

/** The four rules. */
export function validateFakeArrow(canon: FakeArrowCanon, loop: Loop, marks: number[][]): boolean {
  const { rows, cols } = dims(canon);
  if (rows === 0 || cols === 0) return false;
  const signs = arrowSigns(canon, loop);
  if (!signs) return false;
  const fakes = fakesOf(canon, marks);
  if (adjacentFakes(fakes).size > 0) return false;
  const { ids, count } = rooms(canon);
  const painted = Array(count).fill(0);
  const armed = Array(count).fill(false);
  let way = 0; // the loop's direction set by the unpainted arrows: +1 / -1, 0 none yet
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!isArrow(canon, r, c)) continue;
      armed[ids[r][c]] = true;
      if (fakes[r][c] === 1) {
        painted[ids[r][c]]++;
        continue;
      }
      const s = signs[r][c];
      if (s === 0 || (way !== 0 && s !== way)) return false;
      way = s;
    }
  }
  for (let id = 0; id < count; id++) if (!armed[id] || painted[id] !== 1) return false;
  // Every painted arrow is wrong for the loop's direction (either way when none is set).
  const wrongFor = (w: number) =>
    fakes.every((row, r) => row.every((f, c) => f !== 1 || signs[r][c] !== w));
  return way !== 0 ? wrongFor(way) : wrongFor(1) || wrongFor(-1);
}

export interface Broken {
  segments: Set<string>; // "h:r,c" / "v:r,c" segments at a branching cell
  arrows: Set<string>; // "r,c" of arrows outlined red
}

/** What the player's input already breaks (Errors: On). */
export function brokenClues(canon: FakeArrowCanon, loop: Loop, marks: number[][]): Broken {
  const { rows, cols } = dims(canon);
  const segments = new Set<string>();
  const arrows = new Set<string>();
  const deg = degrees(rows, cols, loop);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (deg[r][c] < 3) continue;
      if (loop.h[r]?.[c] === 1) segments.add(`h:${r},${c}`);
      if (c > 0 && loop.h[r]?.[c - 1] === 1) segments.add(`h:${r},${c - 1}`);
      if (loop.v[r]?.[c] === 1) segments.add(`v:${r},${c}`);
      if (r > 0 && loop.v[r - 1]?.[c] === 1) segments.add(`v:${r - 1},${c}`);
    }
  }
  const fakes = fakesOf(canon, marks);
  adjacentFakes(fakes).forEach((k) => arrows.add(k));
  const { ids, count } = rooms(canon);
  const cellsOf: [number, number][][] = Array.from({ length: count }, () => []);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (isArrow(canon, r, c)) cellsOf[ids[r][c]].push([r, c]);
  for (const cells of cellsOf) {
    const painted = cells.filter(([r, c]) => fakes[r][c] === 1);
    if (painted.length > 1) painted.forEach(([r, c]) => arrows.add(`${r},${c}`));
    if (cells.length > 0 && cells.every(([r, c]) => marks[r][c] === DOT)) cells.forEach(([r, c]) => arrows.add(`${r},${c}`));
  }
  // A • arrow with a segment leaving it sideways can't be passed straight.
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!isArrow(canon, r, c) || marks[r][c] !== DOT) continue;
      const [dr, dc] = STEP[canon.cells[r][c]];
      if (hasSegment(loop, r, c, dc, dr) || hasSegment(loop, r, c, -dc, -dr)) arrows.add(`${r},${c}`);
    }
  }
  // On a closed loop: arrows not painted that run against the majority direction.
  const signs = arrowSigns(canon, loop);
  if (signs) {
    let sum = 0;
    signs.forEach((row, r) => row.forEach((s, c) => fakes[r][c] !== 1 && (sum += s)));
    const way = Math.sign(sum);
    if (way !== 0) {
      signs.forEach((row, r) =>
        row.forEach((s, c) => {
          if (fakes[r][c] !== 1 && s === -way) arrows.add(`${r},${c}`);
        })
      );
    }
  }
  return { segments, arrows };
}

/** Cells touched by a loop segment, painted or marked, over all cells, 0-100. */
export function fakeArrowProgress(canon: FakeArrowCanon, loop: Loop, marks: number[][]): number {
  const { rows, cols } = dims(canon);
  if (rows * cols === 0) return 0;
  const deg = degrees(rows, cols, loop);
  let decided = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (deg[r][c] > 0 || (marks[r]?.[c] ?? NONE) !== NONE) decided++;
    }
  }
  return (decided / (rows * cols)) * 100;
}

/** Format problems: what the API's semanticChecks rejects. A board with any can't be saved. */
export function fakeArrowFormatProblems(canon: FakeArrowCanon): FakeArrowProblem[] {
  const { rows, cols } = dims(canon);
  if (rows === 0 || cols === 0 || canon.cells.some((row) => row.length !== cols)) {
    return [{ message: "Rows of cells differ in length", r: 0, c: 0 }];
  }
  const fits = (g: number[][], h: number, w: number) => g.length === h && g.every((line) => line.length === w);
  if (!fits(canon.grids.h, rows - 1, cols) || !fits(canon.grids.v, rows, cols - 1)) {
    return [{ message: `Walls don't match the ${cols}x${rows} grid`, r: 0, c: 0 }];
  }
  if (rows < 2 || cols < 2) return [{ message: "The board must be at least 2x2", r: 0, c: 0 }];
  const problems: FakeArrowProblem[] = [];
  const { ids, count } = rooms(canon);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (
        (r < rows - 1 && wallBelow(canon, r, c) && ids[r][c] === ids[r + 1][c]) ||
        (c < cols - 1 && wallRight(canon, r, c) && ids[r][c] === ids[r][c + 1])
      ) {
        problems.push({ message: `Wall at R${r + 1}C${c + 1} doesn't close off a room`, r, c });
      }
    }
  }
  const armed = Array(count).fill(false);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (isArrow(canon, r, c)) armed[ids[r][c]] = true;
  const reported = new Set<number>();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const id = ids[r][c];
      if (armed[id] || reported.has(id)) continue;
      reported.add(id);
      problems.push({ message: `The room at R${r + 1}C${c + 1} has no arrow`, r, c });
    }
  }
  return problems;
}

/** Misread warnings: suspicious but saveable once overridden. */
export function fakeArrowWarnings(canon: FakeArrowCanon): FakeArrowProblem[] {
  return rooms(canon).count <= 1 ? [{ message: "Only one room", r: 0, c: 0 }] : [];
}

/** Cells of every room that has a format problem "no arrow", for marking on the board. */
export function unarmedRoomCells(canon: FakeArrowCanon): Set<string> {
  const { rows, cols } = dims(canon);
  const { ids, count } = rooms(canon);
  const armed = Array(count).fill(false);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (isArrow(canon, r, c)) armed[ids[r][c]] = true;
  const out = new Set<string>();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!armed[ids[r][c]]) out.add(`${r},${c}`);
  return out;
}

/** Player values for a saved answer: its loop, fakes as SHADED marks, and its other marks. */
export function answerToValues(answer: FakeArrowAnswer): Record<string, number> {
  const marks = (answer.fakes ?? []).map((row, r) =>
    row.map((f, c) => (f === 1 ? SHADED : answer.marks?.[r]?.[c] ?? NONE))
  );
  return toValues(answer.edges, marks);
}
