import { StaringArrows2Canon } from "../types/canon";

// Staring Arrows 2 (type 60). Arrows go in white cells; every arrow faces exactly one
// partner along its row or column (the first arrow it meets, pointing back, with at least
// one white cell between), each number counts the arrows beside it, and the arrow-free
// white cells are connected.
//
// Cells: -1 white, 0-4 black with a number, 5 black. Player states per cell: 0 empty,
// 1 up, 2 right, 3 down, 4 left, 5 dot (no arrow). Player values are "r,c" -> 1..5;
// empty cells are omitted.

export const EMPTY = 0;
export const UP = 1;
export const RIGHT = 2;
export const DOWN = 3;
export const LEFT = 4;
export const DOT = 5;
export const WHITE = -1;
export const BLACK = 5;

/** Row and column step of each arrow, indexed by its state. */
export const STEP: Record<number, [number, number]> = { 1: [-1, 0], 2: [0, 1], 3: [1, 0], 4: [0, -1] };
const NEIGHBOURS: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];

export type Grid = number[][];

export interface StaringArrows2Problem {
  message: string;
  /** The cell the problem is about, if any. */
  cell?: [number, number];
}

export function dims(canon: StaringArrows2Canon): { rows: number; cols: number } {
  return { rows: canon.cells.length, cols: canon.cells[0]?.length ?? 0 };
}

export function isWhite(canon: StaringArrows2Canon, r: number, c: number): boolean {
  return canon.cells[r]?.[c] === WHITE;
}

export const isArrow = (s: number | undefined): boolean => s !== undefined && s >= UP && s <= LEFT;

/** The arrow pointing from (r, c) toward (r2, c2) in the same row or column. */
export function arrowToward(r: number, c: number, r2: number, c2: number): number {
  if (r2 < r) return UP;
  if (r2 > r) return DOWN;
  return c2 > c ? RIGHT : LEFT;
}

export function opposite(d: number): number {
  return ((d + 1) % 4) + 1;
}

export function emptyGrid(canon: StaringArrows2Canon): Grid {
  const { rows, cols } = dims(canon);
  return Array.from({ length: rows }, () => Array<number>(cols).fill(EMPTY));
}

export function fromValues(canon: StaringArrows2Canon, values: Record<string, number>): Grid {
  const grid = emptyGrid(canon);
  for (const [key, val] of Object.entries(values)) {
    const [r, c] = key.split(",").map(Number);
    if (!isWhite(canon, r, c) || !Number.isInteger(val) || val < UP || val > DOT) continue;
    grid[r][c] = val;
  }
  return grid;
}

export function toValues(grid: Grid): Record<string, number> {
  const values: Record<string, number> = {};
  grid.forEach((row, r) => row.forEach((s, c) => s !== EMPTY && (values[`${r},${c}`] = s)));
  return values;
}

export function toAnswer(canon: StaringArrows2Canon, values: Record<string, number>): { arrows: Grid } {
  return { arrows: fromValues(canon, values) };
}

export function answerToValues(
  canon: StaringArrows2Canon,
  answer: { arrows?: number[][] } | null | undefined
): Record<string, number> {
  const arrows = answer?.arrows;
  if (!Array.isArray(arrows)) return {};
  const values: Record<string, number> = {};
  arrows.forEach((row, r) =>
    (Array.isArray(row) ? row : []).forEach((s, c) => {
      if (isWhite(canon, r, c) && Number.isInteger(s) && s >= UP && s <= DOT) values[`${r},${c}`] = s;
    })
  );
  return values;
}

/**
 * Looking from the arrow at (r, c): the first arrow along its direction before a black
 * cell or the border, with its distance, or null. Also the white cells passed on the way.
 */
export function lookAhead(
  canon: StaringArrows2Canon,
  grid: Grid,
  r: number,
  c: number
): { hit: [number, number, number] | null; passed: [number, number][] } {
  const [dr, dc] = STEP[grid[r][c]];
  const passed: [number, number][] = [];
  let nr = r + dr;
  let nc = c + dc;
  let dist = 1;
  while (isWhite(canon, nr, nc)) {
    if (isArrow(grid[nr][nc])) return { hit: [nr, nc, dist], passed };
    passed.push([nr, nc]);
    nr += dr;
    nc += dc;
    dist++;
  }
  return { hit: null, passed };
}

/** Whether the arrow at (r, c) has a valid partner. */
export function hasPartner(canon: StaringArrows2Canon, grid: Grid, r: number, c: number): boolean {
  const { hit } = lookAhead(canon, grid, r, c);
  return !!hit && hit[2] >= 2 && grid[hit[0]][hit[1]] === opposite(grid[r][c]);
}

/** Valid facing pairs, each once: [r1, c1, r2, c2] with (r1, c1) above or left of the other. */
export function validPairs(canon: StaringArrows2Canon, grid: Grid): [number, number, number, number][] {
  const pairs: [number, number, number, number][] = [];
  grid.forEach((row, r) =>
    row.forEach((s, c) => {
      if (s !== DOWN && s !== RIGHT) return;
      if (!hasPartner(canon, grid, r, c)) return;
      const { hit } = lookAhead(canon, grid, r, c);
      pairs.push([r, c, hit![0], hit![1]]);
    })
  );
  return pairs;
}

/** Connected groups of the white cells for which `open` holds. */
function components(canon: StaringArrows2Canon, open: (r: number, c: number) => boolean): number[][] {
  const { rows, cols } = dims(canon);
  const id = Array.from({ length: rows }, () => Array<number>(cols).fill(-1));
  let n = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (id[r][c] >= 0 || !isWhite(canon, r, c) || !open(r, c)) continue;
      const stack: [number, number][] = [[r, c]];
      id[r][c] = n;
      while (stack.length) {
        const [cr, cc] = stack.pop()!;
        for (const [dr, dc] of NEIGHBOURS) {
          const nr = cr + dr;
          const nc = cc + dc;
          if (!isWhite(canon, nr, nc) || id[nr][nc] >= 0 || !open(nr, nc)) continue;
          id[nr][nc] = n;
          stack.push([nr, nc]);
        }
      }
      n++;
    }
  }
  return id;
}

function arrowsBeside(canon: StaringArrows2Canon, grid: Grid, r: number, c: number): { arrows: number; open: number } {
  let arrows = 0;
  let open = 0;
  for (const [dr, dc] of NEIGHBOURS) {
    if (!isWhite(canon, r + dr, c + dc)) continue;
    const s = grid[r + dr][c + dc];
    if (isArrow(s)) arrows++;
    else if (s === EMPTY) open++;
  }
  return { arrows, open };
}

export function validateStaringArrows2(canon: StaringArrows2Canon, grid: Grid): boolean {
  const { rows, cols } = dims(canon);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = canon.cells[r][c];
      if (v === WHITE) {
        if (isArrow(grid[r][c]) && !hasPartner(canon, grid, r, c)) return false;
      } else if (v >= 0 && v <= 4 && arrowsBeside(canon, grid, r, c).arrows !== v) {
        return false;
      }
    }
  }
  const id = components(canon, (r, c) => !isArrow(grid[r][c]));
  return Math.max(-1, ...id.flat()) <= 0;
}

/** Percent of white cells covered by valid pairs (their arrows and the cells between). */
export function staringArrows2Progress(canon: StaringArrows2Canon, grid: Grid): number {
  let white = 0;
  canon.cells.forEach((row) => row.forEach((v) => v === WHITE && white++));
  if (white === 0) return 0;
  const covered = new Set<string>();
  for (const [r1, c1, r2, c2] of validPairs(canon, grid)) {
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) covered.add(`${r},${c}`);
  }
  return Math.round((covered.size / white) * 100);
}

export interface StaringArrows2Errors {
  /** Arrows ("r,c") that can't get a partner any more. */
  arrows: Set<string>;
  /** Numbers ("r,c") already broken. */
  clues: Set<string>;
  /** Dotted cells ("r,c") cut off from other dotted cells. */
  dots: Set<string>;
}

/** What more input can't fix (Errors On). */
export function staringArrows2Errors(canon: StaringArrows2Canon, grid: Grid): StaringArrows2Errors {
  const { rows, cols } = dims(canon);
  const errors: StaringArrows2Errors = { arrows: new Set(), clues: new Set(), dots: new Set() };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = canon.cells[r][c];
      if (v === WHITE) {
        if (!isArrow(grid[r][c])) continue;
        const { hit, passed } = lookAhead(canon, grid, r, c);
        const bad = hit
          ? hit[2] < 2 || grid[hit[0]][hit[1]] !== opposite(grid[r][c])
          : !passed.slice(1).some(([pr, pc]) => grid[pr][pc] === EMPTY);
        if (bad) errors.arrows.add(`${r},${c}`);
      } else if (v >= 0 && v <= 4) {
        const { arrows, open } = arrowsBeside(canon, grid, r, c);
        if (arrows > v || arrows + open < v) errors.clues.add(`${r},${c}`);
      }
    }
  }
  const id = components(canon, (r, c) => !isArrow(grid[r][c]));
  const groups = new Set<number>();
  grid.forEach((row, r) => row.forEach((s, c) => s === DOT && groups.add(id[r][c])));
  if (groups.size > 1) {
    grid.forEach((row, r) => row.forEach((s, c) => s === DOT && errors.dots.add(`${r},${c}`)));
  }
  return errors;
}

/** Format problems: a hard block in the editor, also rejected by the API (semanticChecks[60]). */
export function staringArrows2FormatProblems(canon: StaringArrows2Canon): StaringArrows2Problem[] {
  const problems: StaringArrows2Problem[] = [];
  const { rows, cols } = dims(canon);
  if (canon.cells.some((row) => row.length !== cols)) {
    problems.push({ message: "The grid isn't rectangular" });
    return problems;
  }
  if (rows < 2 || cols < 2) problems.push({ message: "The board must be at least 2x2 cells" });
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = canon.cells[r][c];
      if (v < 0 || v > 4) continue;
      const white = NEIGHBOURS.filter(([dr, dc]) => isWhite(canon, r + dr, c + dc)).length;
      if (v > white) {
        problems.push({ message: `The ${v} at R${r + 1}C${c + 1} has only ${white} white neighbours`, cell: [r, c] });
      }
    }
  }
  return problems;
}

/** Overridable warnings: likely misreads. */
export function staringArrows2Warnings(canon: StaringArrows2Canon): StaringArrows2Problem[] {
  const flat = canon.cells.flat();
  const warnings: StaringArrows2Problem[] = [];
  if (!flat.some((v) => v >= 0 && v <= 4)) warnings.push({ message: "No numbers" });
  if (!flat.includes(WHITE)) warnings.push({ message: "No white cells" });
  return warnings;
}

/** The editor's click cycle: white -> black -> 0 -> 1 -> 2 -> 3 -> 4 -> white. */
const EDIT_CYCLE = [WHITE, BLACK, 0, 1, 2, 3, 4];

export function cycleEditorCell(v: number, step: 1 | -1 = 1): number {
  const i = Math.max(0, EDIT_CYCLE.indexOf(v));
  return EDIT_CYCLE[(i + step + EDIT_CYCLE.length) % EDIT_CYCLE.length];
}

export function createEmptyStaringArrows2(rows: number, cols: number): StaringArrows2Canon {
  return { cells: Array.from({ length: rows }, () => Array<number>(cols).fill(WHITE)) };
}

/** Resize at the bottom / right, new cells white. */
export function resizeStaringArrows2(canon: StaringArrows2Canon, rows: number, cols: number): StaringArrows2Canon {
  return {
    cells: Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) => canon.cells[r]?.[c] ?? WHITE)
    ),
  };
}
