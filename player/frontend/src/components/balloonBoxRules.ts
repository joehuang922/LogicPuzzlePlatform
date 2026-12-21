import { BalloonBoxAnswer, BalloonBoxCanon } from "../types/canon";

// Balloon Box (type 70, 風船箱). Grey cells split into rectangular balloons along the
// dashed lines; a string runs through cell centres from each number to one cell of a
// balloon with that many cells. Every cell is in exactly one set. Ported to Android as
// BalloonBoxRules (BalloonBoxEngine.kt); keep the two in step.

export const GREY = -1;

export interface Segments {
  // rows x (cols-1): string segment between (r, c) and (r, c + 1)
  h: number[][];
  // (rows-1) x cols: string segment between (r, c) and (r + 1, c)
  v: number[][];
}

export interface Walls {
  // (rows-1) x cols: wall between (r, c) and (r + 1, c)
  h: number[][];
  // rows x (cols-1): wall between (r, c) and (r, c + 1)
  v: number[][];
}

export interface BalloonState {
  lines: Segments;
  walls: Walls;
}

export function rowsOf(canon: BalloonBoxCanon): number {
  return canon.cells.length;
}

export function colsOf(canon: BalloonBoxCanon): number {
  return canon.cells[0]?.length ?? 0;
}

export function isGrey(canon: BalloonBoxCanon, r: number, c: number): boolean {
  return canon.cells[r]?.[c] === GREY;
}

function grid(rows: number, cols: number): number[][] {
  return Array.from({ length: Math.max(rows, 0) }, () => Array(Math.max(cols, 0)).fill(0));
}

export function emptyState(rows: number, cols: number): BalloonState {
  return {
    lines: { h: grid(rows, cols - 1), v: grid(rows - 1, cols) },
    walls: { h: grid(rows - 1, cols), v: grid(rows, cols - 1) },
  };
}

export function cloneState(s: BalloonState): BalloonState {
  const copy = (g: number[][]) => g.map((row) => [...row]);
  return {
    lines: { h: copy(s.lines.h), v: copy(s.lines.v) },
    walls: { h: copy(s.walls.h), v: copy(s.walls.v) },
  };
}

// ---- player values: "h:r,c" / "v:r,c" strings, "wh:r,c" / "wv:r,c" walls ----

export function fromValues(canon: BalloonBoxCanon, values: Record<string, number>): BalloonState {
  const s = emptyState(rowsOf(canon), colsOf(canon));
  for (const [key, val] of Object.entries(values)) {
    if (val !== 1) continue;
    const m = /^(h|v|wh|wv):(\d+),(\d+)$/.exec(key);
    if (!m) continue;
    const r = Number(m[2]);
    const c = Number(m[3]);
    const target =
      m[1] === "h" ? s.lines.h : m[1] === "v" ? s.lines.v : m[1] === "wh" ? s.walls.h : s.walls.v;
    if (target[r] && c < target[r].length) target[r][c] = 1;
  }
  return s;
}

export function toValues(s: BalloonState): Record<string, number> {
  const out: Record<string, number> = {};
  const put = (prefix: string, g: number[][]) =>
    g.forEach((row, r) => row.forEach((x, c) => {
      if (x === 1) out[`${prefix}:${r},${c}`] = 1;
    }));
  put("h", s.lines.h);
  put("v", s.lines.v);
  put("wh", s.walls.h);
  put("wv", s.walls.v);
  return out;
}

export function toAnswer(canon: BalloonBoxCanon, values: Record<string, number>): BalloonBoxAnswer {
  const s = fromValues(canon, values);
  return { lines: s.lines, walls: s.walls };
}

export function answerToValues(answer: BalloonBoxAnswer): Record<string, number> {
  return toValues({ lines: answer.lines, walls: answer.walls });
}

// ---- geometry ----

type Cell = [number, number];

/** The cells joined to (r, c) by a string segment. */
export function neighbours(s: BalloonState, r: number, c: number): Cell[] {
  const out: Cell[] = [];
  if (s.lines.h[r]?.[c - 1] === 1) out.push([r, c - 1]);
  if (s.lines.h[r]?.[c] === 1) out.push([r, c + 1]);
  if (s.lines.v[r - 1]?.[c] === 1) out.push([r - 1, c]);
  if (s.lines.v[r]?.[c] === 1) out.push([r + 1, c]);
  return out;
}

export function degree(s: BalloonState, r: number, c: number): number {
  return neighbours(s, r, c).length;
}

export interface Balloons {
  // rows x cols: balloon index of a grey cell, -1 for a white cell
  ids: number[][];
  cells: Cell[][];
  // per balloon: a filled rectangle with no wall inside it
  rect: boolean[];
}

/** Grey areas as split by the walls (a wall only counts between two grey cells). */
export function balloonsOf(canon: BalloonBoxCanon, walls: Walls): Balloons {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  const ids = grid(rows, cols).map((row) => row.map(() => -1));
  const cells: Cell[][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!isGrey(canon, r, c) || ids[r][c] >= 0) continue;
      const id = cells.length;
      const members: Cell[] = [[r, c]];
      ids[r][c] = id;
      for (let i = 0; i < members.length; i++) {
        const [cr, cc] = members[i];
        const next: [number, number, boolean][] = [
          [cr - 1, cc, walls.h[cr - 1]?.[cc] !== 1],
          [cr + 1, cc, walls.h[cr]?.[cc] !== 1],
          [cr, cc - 1, walls.v[cr]?.[cc - 1] !== 1],
          [cr, cc + 1, walls.v[cr]?.[cc] !== 1],
        ];
        for (const [nr, nc, open] of next) {
          if (open && isGrey(canon, nr, nc) && ids[nr][nc] < 0) {
            ids[nr][nc] = id;
            members.push([nr, nc]);
          }
        }
      }
      cells.push(members);
    }
  }
  const rect = cells.map((members, id) => {
    let r0 = Infinity, r1 = -1, c0 = Infinity, c1 = -1;
    for (const [r, c] of members) {
      r0 = Math.min(r0, r); r1 = Math.max(r1, r);
      c0 = Math.min(c0, c); c1 = Math.max(c1, c);
    }
    if ((r1 - r0 + 1) * (c1 - c0 + 1) !== members.length) return false;
    for (const [r, c] of members) {
      if (walls.h[r]?.[c] === 1 && ids[r + 1]?.[c] === id) return false;
      if (walls.v[r]?.[c] === 1 && ids[r]?.[c + 1] === id) return false;
    }
    return true;
  });
  return { ids, cells, rect };
}

export interface Trace {
  // the number cell the string starts from
  start: Cell;
  // the cells after the number, in order
  path: Cell[];
  // the grey cell the string ends in, or null when it stops short (a dead end, a branch,
  // another number or a loop back onto itself)
  end: Cell | null;
}

/** Follows the string from a number that has exactly one segment. */
export function traceFrom(canon: BalloonBoxCanon, s: BalloonState, r: number, c: number): Trace | null {
  const first = neighbours(s, r, c);
  if (first.length !== 1) return null;
  const path: Cell[] = [];
  const seen = new Set<string>([`${r},${c}`]);
  let prev: Cell = [r, c];
  let cur = first[0];
  for (;;) {
    const key = `${cur[0]},${cur[1]}`;
    if (seen.has(key)) return { start: [r, c], path, end: null };
    seen.add(key);
    path.push(cur);
    if (isGrey(canon, cur[0], cur[1])) return { start: [r, c], path, end: cur };
    if (canon.cells[cur[0]][cur[1]] > 0) return { start: [r, c], path, end: null };
    const onward = neighbours(s, cur[0], cur[1]).filter(([nr, nc]) => nr !== prev[0] || nc !== prev[1]);
    if (onward.length !== 1) return { start: [r, c], path, end: null };
    prev = cur;
    cur = onward[0];
  }
}

function numberCells(canon: BalloonBoxCanon): Cell[] {
  const out: Cell[] = [];
  canon.cells.forEach((row, r) => row.forEach((v, c) => {
    if (v > 0) out.push([r, c]);
  }));
  return out;
}

/** How many string segments run from a white cell into each balloon. */
function entries(canon: BalloonBoxCanon, s: BalloonState, b: Balloons): number[] {
  const count = b.cells.map(() => 0);
  b.cells.forEach((members, id) => {
    for (const [r, c] of members) {
      for (const [nr, nc] of neighbours(s, r, c)) {
        if (!isGrey(canon, nr, nc)) count[id]++;
      }
    }
  });
  return count;
}

export function validateBalloonBox(canon: BalloonBoxCanon, s: BalloonState): boolean {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  let whites = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = canon.cells[r][c];
      const nb = neighbours(s, r, c);
      if (v === GREY) {
        if (nb.length > 1) return false;
        if (nb.some(([nr, nc]) => isGrey(canon, nr, nc))) return false;
      } else {
        whites++;
        if (nb.length !== (v > 0 ? 1 : 2)) return false;
      }
    }
  }
  const b = balloonsOf(canon, s.walls);
  if (b.rect.some((ok) => !ok)) return false;
  const hits = b.cells.map(() => 0);
  let covered = 0;
  for (const [r, c] of numberCells(canon)) {
    const t = traceFrom(canon, s, r, c);
    if (!t || !t.end) return false;
    const id = b.ids[t.end[0]][t.end[1]];
    if (b.cells[id].length !== canon.cells[r][c]) return false;
    hits[id]++;
    covered += t.path.length - 1; // the plain white cells between the number and the balloon
  }
  if (hits.some((n) => n !== 1)) return false;
  // Every plain white cell must be on a string: no stray loop away from the numbers.
  return covered === whites - numberCells(canon).length;
}

/** Percentage of cells in finished sets: white cells a string touches, plus the cells of
 * every rectangular balloon exactly one string runs into. */
export function balloonBoxProgress(canon: BalloonBoxCanon, s: BalloonState): number {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  if (rows === 0 || cols === 0) return 0;
  let done = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!isGrey(canon, r, c) && degree(s, r, c) > 0) done++;
    }
  }
  const b = balloonsOf(canon, s.walls);
  const into = entries(canon, s, b);
  b.cells.forEach((members, id) => {
    if (b.rect[id] && into[id] === 1) done += members.length;
  });
  return Math.round((done / (rows * cols)) * 100);
}

export interface Broken {
  // cells tinted red: a white cell with 3+ segments, a grey cell with 2+, either end of a
  // segment joining two grey cells
  cells: Set<string>;
  // numbers drawn red
  numbers: Set<string>;
  // balloon indexes (balloonsOf) tinted red
  balloons: Set<number>;
}

/** Errors the drawn strings and walls already make (the player's "Errors: On"). Grey
 * areas no string reaches are not judged: walls still to come may split them. */
export function brokenParts(canon: BalloonBoxCanon, s: BalloonState): Broken {
  const cells = new Set<string>();
  const numbers = new Set<string>();
  const balloons = new Set<number>();
  canon.cells.forEach((row, r) => row.forEach((v, c) => {
    const nb = neighbours(s, r, c);
    if (v === GREY) {
      if (nb.length > 1) cells.add(`${r},${c}`);
      for (const [nr, nc] of nb) {
        if (isGrey(canon, nr, nc)) {
          cells.add(`${r},${c}`);
          cells.add(`${nr},${nc}`);
        }
      }
    } else if (v > 0) {
      if (nb.length > 1) numbers.add(`${r},${c}`);
    } else if (nb.length > 2) {
      cells.add(`${r},${c}`);
    }
  }));
  const b = balloonsOf(canon, s.walls);
  const into = entries(canon, s, b);
  into.forEach((n, id) => {
    if (n >= 2 || (n === 1 && !b.rect[id])) balloons.add(id);
  });
  for (const [r, c] of numberCells(canon)) {
    const t = traceFrom(canon, s, r, c);
    if (!t?.end) continue;
    const id = b.ids[t.end[0]][t.end[1]];
    if (!b.rect[id] || b.cells[id].length !== canon.cells[r][c]) {
      numbers.add(`${r},${c}`);
      balloons.add(id);
    }
  }
  return { cells, numbers, balloons };
}

// ---- authoring ----

export interface FormatProblem {
  message: string;
  r?: number;
  c?: number;
}

/** Problems that make the canon meaningless: a hard block (mirrors semanticChecks[70]). */
export function balloonBoxFormatProblems(canon: BalloonBoxCanon): FormatProblem[] {
  const out: FormatProblem[] = [];
  const cols = colsOf(canon);
  if (canon.cells.length === 0 || cols === 0) return [{ message: "The grid is empty" }];
  if (canon.cells.some((row) => row.length !== cols)) out.push({ message: "The rows are not all the same length" });
  canon.cells.forEach((row, r) => row.forEach((v, c) => {
    if (!Number.isInteger(v) || v < GREY) out.push({ message: `Cell (${r + 1}, ${c + 1}) holds ${v}`, r, c });
  }));
  return out;
}

/** Likely misreads, overridable. */
export function balloonBoxWarnings(canon: BalloonBoxCanon): FormatProblem[] {
  const out: FormatProblem[] = [];
  const nums = numberCells(canon);
  let greys = 0;
  canon.cells.forEach((row) => row.forEach((v) => {
    if (v === GREY) greys++;
  }));
  if (nums.length === 0) out.push({ message: "No numbers" });
  if (greys === 0) out.push({ message: "No grey cells" });
  const sum = nums.reduce((t, [r, c]) => t + canon.cells[r][c], 0);
  if (nums.length > 0 && greys > 0 && sum !== greys) {
    out.push({ message: `The numbers add up to ${sum}, but there are ${greys} grey cells` });
  }
  const largest = Math.max(0, ...balloonsOf(canon, emptyState(rowsOf(canon), colsOf(canon)).walls).cells.map((m) => m.length));
  for (const [r, c] of nums) {
    if (canon.cells[r][c] > largest) {
      out.push({ message: `The ${canon.cells[r][c]} is bigger than the largest grey area (${largest})`, r, c });
    }
  }
  return out;
}
